import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { tools, type ToolName } from "./tools.js";

const failure = (text: string) => ({
  isError: true as const,
  content: [{ type: "text" as const, text }],
});

export function createServer(fetcher: typeof fetch = fetch, getToken = () => process.env.APIFY_TOKEN) {
  const server = new Server(
    { name: "wandersport-b2b-mcp", version: "0.1.0" },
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
    const url = new URL("https://api.apify.com/v2/acts/wandersport~" + tool.slug + "/run-sync-get-dataset-items");
    url.searchParams.set("maxTotalChargeUsd", String(maxTotalChargeUsd));
    try {
      const response = await fetcher(url, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(input),
        redirect: "error",
        signal: AbortSignal.any([extra.signal, AbortSignal.timeout(300_000)]),
      });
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
