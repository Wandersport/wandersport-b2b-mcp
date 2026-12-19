import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import Ajv from "ajv";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { DockerfileParser } from "dockerfile-ast";
import { createServer } from "../dist/server.js";

const examples = {
  audit_website_redesign: ["website-redesign-lead-scorer", { urls: ["https://example.com/"], maxConcurrency: 2 }],
  enrich_b2b_firmographics: ["b2b-tech-firmographic-enricher", { domains: ["example.com"] }],
  find_vscode_opportunities: ["vscode-extension-opportunity-finder", { searchQueries: ["csv"], maxRating: 3 }],
  analyze_github_repo_commercial: ["github-repo-commercial-analyzer", { repositories: ["owner/repo"], checkFunding: true }],
  find_apify_store_gaps: ["apify-store-opportunity-finder", { search: "scraper", sortBy: "popularity" }],
  monitor_eu_remote_jobs: ["eu-remote-tech-jobs-monitor", { keywords: ["python"], maxJobs: 10, onlyNew: true, seenStoreName: "test-seen" }],
};

async function connected(t, fetcher, token = "mock-credential") {
  const server = createServer(fetcher, () => token);
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });
  return client;
}

test("all six tools use exactly one fixed authenticated POST and preserve Actor inputs", async t => {
  const calls = [];
  const client = await connected(t, async (url, options) => {
    calls.push({ url: String(url), options });
    return new Response(JSON.stringify([{ score: 42 }]), { status: 200 });
  });
  for (const [name, [slug, args]] of Object.entries(examples)) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, undefined);
    assert.deepEqual(JSON.parse(result.content[0].text), [{ score: 42 }]);
    const call = calls.at(-1);
    assert.equal(call.url, "https://api.apify.com/v2/acts/wandersport~" + slug + "/run-sync-get-dataset-items?maxTotalChargeUsd=0.25");
    assert.equal(call.options.method, "POST");
    assert.equal(call.options.headers.Authorization, "Bearer mock-credential");
    assert.equal(call.options.redirect, "error");
    assert.deepEqual(JSON.parse(call.options.body), args);
  }
  assert.equal(calls.length, 6);
  await client.callTool({ name: "audit_website_redesign", arguments: { maxTotalChargeUsd: 0.01 } });
  assert.match(calls.at(-1).url, /maxTotalChargeUsd=0\.01$/);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), {});
});

test("strict schemas and cost ceiling reject invalid inputs before any HTTP request", async t => {
  let calls = 0;
  const client = await connected(t, async () => { calls++; throw Error("unexpected"); });
  for (const [name, args] of [
    ["audit_website_redesign", { maxTotalChargeUsd: 0 }],
    ["audit_website_redesign", { maxTotalChargeUsd: -1 }],
    ["audit_website_redesign", { maxTotalChargeUsd: 0.25001 }],
    ["audit_website_redesign", { maxTotalChargeUsd: "0.05" }],
    ["audit_website_redesign", { urls: ["ftp://example.com"] }],
    ["audit_website_redesign", { urls: ["https://user:password@example.com"] }],
    ["audit_website_redesign", { urls: [] }],
    ["audit_website_redesign", { maxConcurrency: 21 }],
    ["enrich_b2b_firmographics", { domains: [""] }],
    ["find_vscode_opportunities", { maxRating: 6 }],
    ["analyze_github_repo_commercial", { minStars: 1.5 }],
    ["find_apify_store_gaps", { sortBy: "unknown" }],
    ["monitor_eu_remote_jobs", { seenStoreName: "bad store" }],
    ["monitor_eu_remote_jobs", { actor: "other/actor" }],
  ]) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true, name + JSON.stringify(args));
  }
  assert.equal(calls, 0);
});

test("HTTP errors, network errors and unexpected datasets do not retry or leak credentials", async t => {
  let calls = 0;
  const client = await connected(t, async () => {
    calls++;
    if (calls === 1) return new Response("mock-credential", { status: 429 });
    if (calls === 2) throw Error("mock-credential");
    if (calls === 3) return Response.json({ error: "mock-credential" });
    return Response.json([{ echo: "mock-credential" }]);
  });
  for (let i = 1; i <= 4; i++) {
    const result = await client.callTool({ name: "audit_website_redesign", arguments: {} });
    assert.equal(calls, i);
    assert.equal(result.isError, i < 4 ? true : undefined);
    assert.doesNotMatch(JSON.stringify(result), /mock-credential/);
  }
});

test("real stdio initialize, list six strict schemas and missing token", async t => {
  const client = new Client({ name: "stdio-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/index.js"],
    env: { APIFY_TOKEN: "" },
    stderr: "pipe",
  });
  await client.connect(transport);
  t.after(() => client.close());
  assert.equal(client.getServerVersion().name, "wandersport-b2b-mcp");
  assert.equal(client.getServerVersion().version, "1.1.0");
  const { tools } = await client.listTools();
  assert.equal(tools.length, 6);
  assert.deepEqual(new Set(tools.map(tool => tool.name)), new Set(Object.keys(examples)));
  const ajv = new Ajv2020({ strict: false });
  addFormats(ajv);
  for (const tool of tools) {
    const schema = tool.inputSchema;
    const validate = ajv.compile(schema);
    assert.equal(schema.additionalProperties, false);
    assert.equal(validate(examples[tool.name][1]), true, JSON.stringify(validate.errors));
    assert.equal(validate({ maxTotalChargeUsd: 0 }), false);
    assert.equal(validate({ maxTotalChargeUsd: 0.26 }), false);
    assert.equal(validate({ unrecognized: true }), false);
  }
  const response = await client.callTool({ name: "audit_website_redesign", arguments: {} });
  assert.equal(response.isError, true);
  assert.match(response.content[0].text, /APIFY_TOKEN.*https:\/\/console\.apify\.com\/settings\/integrations/);
});

test("daily cap gates the paid POST and settles only accounted, matching run metadata", async t => {
  const dir = mkdtempSync(join(tmpdir(), "mcp-budget-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [key, value] of Object.entries({
    WANDERSPORT_MCP_DAILY_CAP_USD: "0.25",
    WANDERSPORT_MCP_LEDGER_PATH: join(dir, "ledger"),
  })) {
    const old = process.env[key];
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    process.env[key] = value;
  }
  for (const mode of ["success", "timeout", "wrongRun", "pending", "missing"]) {
    let starts = 0;
    const run = { id: "run1", status: "SUCCEEDED", finishedAt: "2025-01-01T00:00:00Z" };
    const client = await connected(t, async (url, options) => {
      if (options.method === "POST") {
        starts++;
        if (mode === "timeout") throw Error("timeout");
        return Response.json({ data: { id: run.id, status: "RUNNING" } });
      }
      if (String(url).endsWith("?waitForFinish=60")) return Response.json({ data: run });
      if (String(url).endsWith("/dataset/items")) return Response.json([{ usageTotalUsd: 0 }]);
      return Response.json({ data: { ...run, id: mode === "wrongRun" ? "other" : run.id,
        chargedEventCounts: { audit: 1 }, accountedChargedEventCounts: { audit: mode === "pending" ? 0 : 1 },
        usageTotalUsd: mode === "missing" ? null : 0.05 } });
    }, "test-" + mode);
    const call = maxTotalChargeUsd => client.callTool({ name: "audit_website_redesign", arguments: { maxTotalChargeUsd } });
    assert.equal((await client.listTools()).tools.length, 6);
    assert.equal(Boolean((await call(0.25)).isError), mode === "timeout");
    assert.equal((await call(0.21)).isError, true);
    assert.equal(starts, 1);
    assert.equal(Boolean((await call(0.20)).isError), mode !== "success");
    assert.equal(starts, mode === "success" ? 2 : 1);
  }
});

test("registry manifest validates against official schema and agrees with package metadata", () => {
  const json = file => JSON.parse(readFileSync(file, "utf8"));
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const validate = ajv.compile(json("test/registry-schema.json"));
  const manifest = json("server.json");
  const pkg = json("package.json");
  assert.equal(validate(manifest), true, JSON.stringify(validate.errors));
  assert.equal(manifest.name, pkg.mcpName);
  assert.equal(manifest.version, pkg.version);
  assert.equal(json("package-lock.json").version, pkg.version);
  assert.equal(json("package-lock.json").packages[""].version, pkg.version);
  assert.equal(json("manifest.json").version, pkg.version);
  assert.equal(manifest.packages[0].registryType, "mcpb");
  assert.equal(manifest.packages[0].identifier, `${manifest.repository.url}/releases/download/v${pkg.version}/${pkg.name}.mcpb`);
  assert.equal(manifest.packages[0].version, pkg.version);
});

test("Dockerfile parses as a multi-stage non-root stdio image", () => {
  const file = DockerfileParser.parse(readFileSync("Dockerfile", "utf8"));
  const instructions = file.getInstructions();
  assert.equal(instructions.filter(i => i.getKeyword() === "FROM").length, 2);
  assert.equal(instructions.at(-1).getKeyword(), "ENTRYPOINT");
  assert.match(instructions.at(-1).getArgumentsContent(), /dist\/index\.js/);
  assert.ok(instructions.some(i => i.getKeyword() === "LABEL" && i.getArgumentsContent() === 'io.modelcontextprotocol.server.name="io.github.Wandersport/wandersport-b2b-mcp"'));
  assert.ok(instructions.some(i => i.getKeyword() === "USER" && i.getArgumentsContent() === "node"));
});
