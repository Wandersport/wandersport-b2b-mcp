import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { tools, type ToolName } from "./tools.js";
import { setTimeout as delay } from "node:timers/promises";
import { reserve } from "./ledger.js";

// The synchronous dataset endpoint has no billing metadata. With a ledger,
// follow the specific run, never the Actor's "last run" or dataset contents.
async function meteredRun(fetcher: typeof fetch, url: URL, init: RequestInit, settle: (usd: string) => Promise<void>) {
  url.searchParams.set("waitForFinish", "60");
  const get: RequestInit = { headers: init.headers, redirect: "error", signal: init.signal };
  let response = await fetcher(url, init);
  if (!response.ok) return response;
  let run = (await response.json()).data;
  const id = run.id;
  if (typeof id !== "string" || !/^[a-zA-Z0-9]+$/.test(id)) throw Error();
  const endpoint = `https://api.apify.com/v2/actor-runs/${id}`;
  while (["READY", "RUNNING", "TIMING-OUT", "ABORTING"].includes(run.status)) {
    response = await fetcher(endpoint + "?waitForFinish=60", get);
    if (!response.ok) return response;
    run = (await response.json()).data;
    if (run.id !== id) throw Error();
  }
  if (run.status !== "SUCCEEDED") throw Error();
  const dataset = await fetcher(endpoint + "/dataset/items", get);
  if (!dataset.ok) return dataset;

  // Apify documents eventual consistency for usage totals. Refetch after
  // the finalization window; missing evidence never frees a reservation.
  const finished = Date.parse(run.finishedAt);
  if (!Number.isFinite(finished) || finished > Date.now()) return dataset;
  try {
    await delay(Math.max(0, finished + 10_000 - Date.now()), undefined, { signal: init.signal! });
    const check = await fetcher(endpoint, get);
    if (!check.ok) return dataset;
    const final = (await check.json()).data;
    const charge = final.usageTotalUsd;
    if (final.id === id && final.status === "SUCCEEDED" && final.finishedAt === run.finishedAt &&
        typeof charge === "number" && Number.isFinite(charge) && charge >= 0 &&
        final.chargedEventCounts && final.accountedChargedEventCounts &&
        Object.entries(final.chargedEventCounts).every(([key, count]) =>
          Number.isSafeInteger(count) && count === final.accountedChargedEventCounts[key])) {
      await settle(String(charge));
    }
  } catch {
    // The full cap was durably reserved. Do not retry a successful paid run.
  }
  return dataset;
}

const failure = (text: string) => ({
  isError: true as const,
  content: [{ type: "text" as const, text }],
});

export function createServer(fetcher: typeof fetch = fetch, getToken = () => process.env.APIFY_TOKEN) {
  const server = new Server(
    { name: "wandersport-b2b-mcp", version: "1.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: Object.entries(tools).map(([name, tool]) => ({
      name,
      description: tool.description,
      inputSchema: z.toJSONSchema(tool.schema) as { type: "object" },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const name = request.params.name;
    if (!Object.hasOwn(tools, name)) return failure("Unknown tool.");
    const tool = tools[name as ToolName];
    const parsed = tool.schema.safeParse(request.params.arguments ?? {});
    if (!parsed.success) {
      // Only paths and generic issue codes: validation values can contain credentials.
      return failure("Invalid input: " + parsed.error.issues.map(issue =>
        (issue.path.join(".") || "input") + " (" + issue.code + ")"
      ).join(", "));
    }
    const token = getToken()?.trim();
    if (!token) {
      return failure("APIFY_TOKEN is required to run paid Actors. Create your token at https://console.apify.com/settings/integrations and set it in the MCP server environment.");
    }
    const { maxTotalChargeUsd = 0.25, ...input } = parsed.data;
    let settle;
    try {
      settle = await reserve(token, maxTotalChargeUsd);
    } catch (error) {
      return failure(error instanceof Error ? error.message : "Cannot reserve daily budget. Check ledger settings.");
    }
    const route = settle ? "actors/wandersport~" + tool.slug + "/runs" : "acts/wandersport~" + tool.slug + "/run-sync-get-dataset-items";
    const url = new URL("https://api.apify.com/v2/" + route);
    url.searchParams.set("maxTotalChargeUsd", String(maxTotalChargeUsd));
    try {
      const init: RequestInit = {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(input),
        redirect: "error",
        signal: AbortSignal.any([extra.signal, AbortSignal.timeout(300_000)]),
      };
      const response = settle ? await meteredRun(fetcher, url, init, settle) : await fetcher(url, init);
      if (!response.ok) {
        return failure("Apify returned HTTP " + response.status + ". Check the Apify Console for run status and charges before attempting another run.");
      }
      const result: unknown = await response.json();
      if (!Array.isArray(result)) return failure("Apify returned an unexpected dataset response. Check the Console before attempting another run.");
      // Protect credentials even if the upstream service unexpectedly echoes them.
      const secrets = [token, "githubToken" in input ? input.githubToken : undefined];
      let text = JSON.stringify(result);
      for (const secret of secrets) {
        if (typeof secret === "string" && secret) {
          text = text.replaceAll(JSON.stringify(secret).slice(1, -1), "[REDACTED]");
        }
      }
      return { content: [{ type: "text" as const, text }] };
    } catch {
      return failure("Apify request failed, timed out or was cancelled. A run may have started and incurred charges. Check the Apify Console before attempting another run.");
    }
  });
  return server;
}
