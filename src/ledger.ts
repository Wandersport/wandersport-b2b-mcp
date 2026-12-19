import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, mkdir, open, readdir, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const scale = 18;
const staleMs = 30_000;
const waitMs = 5_000;
const unitsPattern = /^(0|[1-9][0-9]{0,119})$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

class LedgerError extends Error {}

type Entry = { spent: string; reservations: Record<string, string> };
type State = { version: 1; revision: number; entries: Record<string, Entry> };

function refuse(message: string): never {
  throw new LedgerError(message);
}

function code(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException)?.code;
}

// Monetary amounts are integer units of 10^-18 USD. Round charges upward.
function amount(value: string, exponentAllowed = false): bigint {
  const match = /^(0|[1-9][0-9]{0,99})(?:\.([0-9]{1,100}))?(?:e([+-]?[0-9]{1,3}))?$/.exec(value);
  if (!match || (!exponentAllowed && match[3] !== undefined)) {
    refuse("Invalid USD amount. Use a nonnegative decimal.");
  }
  const fraction = match[2] ?? "";
  const digits = BigInt(match[1] + fraction);
  const shift = scale - fraction.length + Number(match[3] ?? 0);
  if (shift >= 0) return digits * 10n ** BigInt(shift);
  const divisor = 10n ** BigInt(-shift);
  return (digits + divisor - 1n) / divisor;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validUnits(value: unknown): value is string {
  return typeof value === "string" && unitsPattern.test(value);
}

function validate(value: unknown, revision: number): State {
  if (!object(value) || value.version !== 1 || value.revision !== revision ||
      Object.keys(value).length !== 3 || !object(value.entries)) {
    refuse("Spend ledger is corrupt. Restore a verified ledger before retrying.");
  }
  for (const [key, entry] of Object.entries(value.entries)) {
    if (!/^[0-9a-f]{64}:\d{4}-\d{2}-\d{2}$/.test(key) ||
        !object(entry) || Object.keys(entry).length !== 2 ||
        !validUnits(entry.spent) || !object(entry.reservations)) {
      refuse("Spend ledger is corrupt. Restore a verified ledger before retrying.");
    }
    for (const [id, reserved] of Object.entries(entry.reservations)) {
      if (!uuidPattern.test(id) || !validUnits(reserved) || reserved === "0") {
        refuse("Spend ledger is corrupt. Restore a verified ledger before retrying.");
      }
    }
  }
  return value as State;
}

function defaultPath(): string {
  const cache = process.platform === "darwin"
    ? join(homedir(), "Library", "Caches")
    : process.env.XDG_CACHE_HOME || join(homedir(), ".cache");
  return join(cache, "wandersport-b2b-mcp", "daily-spend.json");
}

async function readPrivate(path: string): Promise<{ text: string; mtime: number }> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) {
      refuse("Spend ledger files must be private regular files owned by the current user.");
    }
    return { text: await file.readFile("utf8"), mtime: stat.mtimeMs };
  } finally {
    await file.close();
  }
}

async function syncDirectory(path: string): Promise<void> {
  const directory = await open(dirname(path), "r");
  try {
    await directory.sync();
  } finally {
    await directory.close();
  }
}

// Publish a fully written immutable file with atomic create-if-absent semantics.
// The hard link is also the fencing operation for each ledger revision.
async function publish(path: string, value: unknown): Promise<boolean> {
  const temp = join(dirname(path), ".wandersport-ledger-" + randomUUID());
  const file = await open(temp, "wx", 0o600);
  try {
    try {
      await file.writeFile(JSON.stringify(value));
      await file.sync();
    } finally {
      await file.close();
    }
    try {
      await link(temp, path);
    } catch (error) {
      if (code(error) === "EEXIST") return false;
      throw error;
    }
    await syncDirectory(path);
    return true;
  } finally {
    await unlink(temp);
  }
}

function revisionPath(path: string, revision: number): string {
  return revision === 0 ? path : path + ".rev-" + revision;
}

async function latest(path: string): Promise<State> {
  const name = basename(path);
  const files = await readdir(dirname(path));
  const revisions = files.filter(file => file.startsWith(name + ".rev-"))
    .map(file => Number(file.slice(name.length + 5)));
  revisions.sort((a, b) => a - b);
  if (revisions.some((revision, index) => revision !== index + 1) ||
      (revisions.length > 0 && !files.includes(name))) {
    // A concurrent directory scan can miss a newly linked predecessor. Refuse safely.
    refuse("Spend ledger revision history is incomplete. Check the ledger before retrying.");
  }
  if (!files.includes(name)) {
    await publish(path, { version: 1, revision: 0, entries: {} });
  }
  // Each revision is a full snapshot, not a delta. Never replay old snapshots.
  const base = validate(JSON.parse((await readPrivate(path)).text), 0);
  if (!revisions.length) return base;
  const { text } = await readPrivate(revisionPath(path, revisions.length));
  return validate(JSON.parse(text), revisions.length);
}

async function expired(lock: string): Promise<boolean> {
  try {
    const { text, mtime } = await readPrivate(lock);
    const owner: unknown = JSON.parse(text);
    if (!object(owner) || Object.keys(owner).length !== 1 ||
        typeof owner.pid !== "number" || !Number.isSafeInteger(owner.pid) || owner.pid <= 0) {
      refuse("Spend ledger lock is corrupt. Check the ledger before retrying.");
    }
    if (Date.now() - mtime < staleMs) return false;
    try {
      process.kill(owner.pid, 0);
      return false;
    } catch (error) {
      // Permission denied or PID reuse means we cannot establish owner death.
      if (code(error) === "ESRCH") return true;
      return false;
    }
  } catch (error) {
    if (code(error) === "ENOENT") return false;
    throw error;
  }
}

async function update(path: string, change: (state: State) => void): Promise<void> {
  const deadline = Date.now() + waitMs;
  const created = await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  if (created) {
    // Persist newly created directory entries as well as the ledger's own links.
    let directory = dirname(path);
    while (true) {
      await syncDirectory(directory);
      if (directory === created) break;
      directory = dirname(directory);
    }
  }
  do {
    const state = await latest(path);
    const lock = path + ".lock-" + state.revision;
    const next = revisionPath(path, state.revision + 1);
    // The wx temporary file is initialized before its exclusive publication as the lock.
    if (await publish(lock, { pid: process.pid })) {
      try {
        // Recheck the revision after acquiring the lock: a previous holder may have committed.
        const current = await latest(path);
        if (current.revision !== state.revision) continue;
        change(current);
        current.revision++;
        validate(current, current.revision);
        if (await publish(next, current)) return;
      } finally {
        await unlink(lock);
      }
    } else if (await expired(lock)) {
      // Fence the dead owner by committing an unchanged new generation. Never
      // unlink a contested lock until that generation has been permanently retired.
      state.revision++;
      await publish(next, state);
    }
    await delay(20);
  } while (Date.now() < deadline);
  refuse("Spend ledger is busy. Retry after the other process finishes.");
}

async function safeUpdate(path: string, change: (state: State) => void): Promise<void> {
  try {
    await update(path, change);
  } catch (error) {
    if (error instanceof LedgerError) throw error;
    refuse("Spend ledger is unavailable or corrupt. Check its storage and permissions before retrying.");
  }
}

export async function reserve(token: string, cap: number): Promise<undefined | ((actualUsd: string) => Promise<void>)> {
  const daily = process.env.WANDERSPORT_MCP_DAILY_CAP_USD;
  if (daily === undefined) return undefined;
  if (!/^(0|[1-9][0-9]{0,99})(?:\.[0-9]{1,18})?$/.test(daily)) {
    refuse("Invalid daily spend limit. Set WANDERSPORT_MCP_DAILY_CAP_USD to a decimal with at most 18 fractional digits.");
  }
  const limit = amount(daily);
  if (!Number.isFinite(cap) || cap <= 0 || typeof token !== "string" || token.length === 0) {
    refuse("Invalid reservation. Supply a nonempty token and a positive finite USD cap.");
  }
  const reserved = amount(String(cap), true);
  if (reserved > limit) refuse("Daily spend limit would be exceeded. Reduce the requested cap or wait until the next UTC day.");
  const configuredPath = process.env.WANDERSPORT_MCP_LEDGER_PATH;
  if (configuredPath === "") refuse("Invalid ledger configuration. Set a nonempty ledger file location.");
  const path = resolve(configuredPath ?? defaultPath());
  const hash = createHash("sha256").update(token).digest("hex");
  let key = "";
  const id = randomUUID();
  await safeUpdate(path, state => {
    key = hash + ":" + new Date().toISOString().slice(0, 10);
    const entry = state.entries[key] ??= { spent: "0", reservations: {} };
    const total = Object.values(entry.reservations).reduce((sum, value) => sum + BigInt(value), BigInt(entry.spent));
    if (total + reserved > limit) {
      refuse("Daily spend limit would be exceeded. Reduce the requested cap or wait until the next UTC day.");
    }
    entry.reservations[id] = reserved.toString();
  });

  let used = false;
  return async actualUsd => {
    if (used) refuse("Spend reservation has already been settled or attempted.");
    used = true;
    if (typeof actualUsd !== "string") refuse("Invalid actual USD amount. The reservation remains charged.");
    const actual = amount(actualUsd);
    await safeUpdate(path, state => {
      const entry = state.entries[key];
      if (!entry || entry.reservations[id] !== reserved.toString()) {
        refuse("Spend reservation is missing. Check the ledger before retrying.");
      }
      entry.spent = (BigInt(entry.spent) + actual).toString();
      delete entry.reservations[id];
    });
  };
}
