import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const moduleUrl = new URL("../dist/ledger.js", import.meta.url).href;
const { reserve } = await import(moduleUrl);
const dailyEnv = "WANDERSPORT_MCP_DAILY_CAP_USD";
const pathEnv = "WANDERSPORT_MCP_LEDGER_PATH";
const token = "synthetic-private-token-for-ledger-tests";

async function isolated(t, daily = "1") {
  const dir = await mkdtemp(join(tmpdir(), "ledger-test-"));
  const path = join(dir, "ledger.json");
  const oldDaily = process.env[dailyEnv];
  const oldPath = process.env[pathEnv];
  process.env[dailyEnv] = daily;
  process.env[pathEnv] = path;
  t.after(async () => {
    if (oldDaily === undefined) delete process.env[dailyEnv];
    else process.env[dailyEnv] = oldDaily;
    if (oldPath === undefined) delete process.env[pathEnv];
    else process.env[pathEnv] = oldPath;
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, path };
}

function child(cap) {
  return new Promise((resolve, reject) => {
    const script = `
      const { reserve } = await import(process.argv[1]);
      try {
        await reserve(process.argv[2], Number(process.argv[3]));
        console.log("reserved");
      } catch (error) {
        console.log(error.message);
      }
    `;
    const proc = spawn(process.execPath, ["--input-type=module", "-e", script, moduleUrl, token, String(cap)], {
      env: process.env, stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", chunk => { stdout += chunk; });
    proc.stderr.on("data", chunk => { stderr += chunk; });
    proc.on("error", reject);
    proc.on("close", code => {
      if (code !== 0) reject(new Error(stderr));
      else resolve(stdout.trim());
    });
  });
}

test("disabled ignores cap and path and creates no ledger", async t => {
  const { dir } = await isolated(t);
  delete process.env[dailyEnv];
  assert.equal(await reserve("", NaN), undefined);
  assert.deepEqual(await readdir(dir), []);
});

test("strict daily configuration and invalid requested caps", async t => {
  const { dir } = await isolated(t);
  for (const invalid of ["", "NaN", "Infinity", "-1", "+1", " 1", "1 ", "1\n", "1e2", ".1", "0.1234567890123456789"]) {
    process.env[dailyEnv] = invalid;
    await assert.rejects(reserve(token, 0.1), /Invalid daily spend limit/);
  }
  process.env[dailyEnv] = "1";
  for (const invalid of [0, -1, NaN, Infinity, "0.1"]) {
    await assert.rejects(reserve(token, invalid), /Invalid reservation/);
  }
  process.env[dailyEnv] = "0";
  await assert.rejects(reserve(token, 0.1), /limit would be exceeded/);
  assert.deepEqual(await readdir(dir), []);
});

test("exact settlement, unknown spend, and single-use callback", async t => {
  await isolated(t, "0.3");
  const settle = await reserve(token, 0.2);
  await assert.rejects(reserve(token, 0.2), /limit would be exceeded/);
  await settle("0.1");
  await assert.rejects(settle("0"), /already been settled/);
  const unknown = await reserve(token, 0.2);
  await assert.rejects(unknown("unknown"), /Invalid USD amount/);
  await assert.rejects(unknown("0"), /already been settled/);
  await assert.rejects(reserve(token, 0.000000000000000001), /limit would be exceeded/);
});

test("settlement records over-cap actual and rounds tiny charges upward", async t => {
  await isolated(t, "0.3");
  const settle = await reserve(token, 0.1);
  await settle("0.3000000000000000001");
  await assert.rejects(reserve(token, 1e-18), /limit would be exceeded/);
  const tiny = await reserve("other", 1e-30);
  await tiny("0");
  assert.equal(typeof await reserve("other", 0.3), "function");
});

test("multiple real children share a cap, with private hashed storage", async t => {
  const { dir } = await isolated(t);
  const outcomes = await Promise.all(Array.from({ length: 6 }, () => child(0.4)));
  assert.equal(outcomes.filter(result => result === "reserved").length, 2, outcomes.join("\n"));
  assert.equal(outcomes.filter(result => /limit would be exceeded/.test(result)).length, 4, outcomes.join("\n"));
  await assert.rejects(reserve(token, 0.3), /limit would be exceeded/);
  const hash = createHash("sha256").update(token).digest("hex");
  let foundHash = false;
  for (const file of await readdir(dir)) {
    const path = join(dir, file);
    const contents = await readFile(path, "utf8");
    assert.equal(contents.includes(token), false);
    foundHash ||= contents.includes(hash);
    assert.equal((await stat(path)).mode & 0o077, 0);
  }
  assert.equal(foundHash, true);
});

test("stale dead owner is fenced and a live owner retains its lock", async t => {
  const { path } = await isolated(t);
  const dead = spawn(process.execPath, ["-e", ""]);
  await new Promise((resolve, reject) => {
    dead.once("exit", resolve);
    dead.once("error", reject);
  });
  const lock = path + ".lock-0";
  await writeFile(path, JSON.stringify({ version: 1, revision: 0, entries: {} }), { mode: 0o600 });
  await writeFile(lock, JSON.stringify({ pid: dead.pid }), { mode: 0o600 });
  const past = new Date(Date.now() - 60_000);
  await utimes(lock, past, past);
  const outcomes = await Promise.all([child(0.4), child(0.4), child(0.4)]);
  assert.equal(outcomes.filter(result => result === "reserved").length, 2, outcomes.join("\n"));
  assert.equal(outcomes.filter(result => /limit would be exceeded/.test(result)).length, 1);
  const active = path + ".lock-3";
  await writeFile(active, JSON.stringify({ pid: process.pid }), { mode: 0o600 });
  await utimes(active, past, past);
  await assert.rejects(reserve(token, 0.1), /ledger is busy/);
  assert.equal(JSON.parse(await readFile(active, "utf8")).pid, process.pid);
});

test("corrupt ledger refuses without leaking path or token", async t => {
  const { path } = await isolated(t);
  await reserve(token, 0.1);
  await writeFile(path, JSON.stringify({ version: 1, revision: 0, entries: { invalid: {} } }), { mode: 0o600 });
  await assert.rejects(reserve(token, 0.1), error => {
    assert.match(error.message, /corrupt/);
    assert.equal(error.message.includes(path), false);
    assert.equal(error.message.includes(token), false);
    return true;
  });
});

test("UTC day and token isolation, including settlement across midnight", async t => {
  await isolated(t);
  const NativeDate = globalThis.Date;
  let now = NativeDate.parse("2026-01-01T23:59:59Z");
  globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  t.after(() => { globalThis.Date = NativeDate; });
  const settle = await reserve(token, 1);
  await reserve("another-token", 1);
  await assert.rejects(reserve(token, 0.1), /limit would be exceeded/);
  now += 2000;
  await reserve(token, 1);
  await settle("0.2");
  await assert.rejects(reserve(token, 0.1), /limit would be exceeded/);
  now -= 2000;
  await reserve(token, 0.8);
});
