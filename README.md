# Wandersport B2B Research MCP Server

Find website redesign leads, enrich B2B company firmographics, discover VS Code extension and Apify Store opportunities, analyze GitHub repositories, and monitor EU remote tech jobs from an MCP client.

This free MIT-licensed TypeScript stdio wrapper invokes Daniel Vazquez's six paid Apify Actors using your own Apify account. Tool discovery works without a token. Find the [v1.1.0 MCPB release](https://github.com/Wandersport/wandersport-b2b-mcp/releases/tag/v1.1.0) and check the [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=wandersport-b2b-mcp).

## Glama

[![Glama quality score](https://glama.ai/mcp/servers/Wandersport/wandersport-b2b-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Wandersport/wandersport-b2b-mcp)

See the [Glama listing](https://glama.ai/mcp/servers/Wandersport/wandersport-b2b-mcp) for quality information and use the [Glama MCP Inspector](https://glama.ai/mcp/inspector) to inspect tools.

## Tools and pricing

| MCP tool | Apify Actor | Charge per result |
| --- | --- | ---: |
| `audit_website_redesign` | [Website Redesign Lead Scorer](https://apify.com/wandersport/website-redesign-lead-scorer) | $0.001/audit |
| `enrich_b2b_firmographics` | [B2B Tech Firmographic Enricher](https://apify.com/wandersport/b2b-tech-firmographic-enricher) | $0.001/company |
| `find_vscode_opportunities` | [VS Code Extension Opportunity Finder](https://apify.com/wandersport/vscode-extension-opportunity-finder) | $0.005/extension |
| `analyze_github_repo_commercial` | [GitHub Repo Commercial Analyzer](https://apify.com/wandersport/github-repo-commercial-analyzer) | $0.005/repo |
| `find_apify_store_gaps` | [Apify Store Opportunity Finder](https://apify.com/wandersport/apify-store-opportunity-finder) | $0.005/actor |
| `monitor_eu_remote_jobs` | [EU Remote Tech Jobs Monitor](https://apify.com/wandersport/eu-remote-tech-jobs-monitor) | $0.004/job |

Public pricing metadata checked December 18, 2026. Every Actor also charges $0.00005 per GB of Actor start memory, minimum one event. The current default of 4 GB means $0.00020 per run. Current metadata lists no separate dataset-item charge. The $0.001 audit and firmographic prices are 30-day launch rates. Check the linked Actor pages for current pricing and your Apify plan terms.

Every tool accepts optional `maxTotalChargeUsd`, default $0.25, with a hard maximum of $0.25 and a strictly positive minimum. Apify enforces the requested per-run charge limit. Repeated calls can incur repeated charges. The wrapper never retries requests; a timeout, cancellation or failed response may still have started a paid run. Review your Apify Console before calling again. Runs use each Actor's current default build.

### Optional shared daily budget

Disabled by default. Set `WANDERSPORT_MCP_DAILY_CAP_USD=1.00` in every participating server process to allow up to $1 per token per UTC day. Use a nonnegative decimal (zero stops paid calls). Unset the variable to disable. Tool discovery never opens the ledger.

Each call reserves its full per-run limit before the paid POST. For example, with $0.80 already spent or reserved, a $0.25 request is refused; request at most $0.20 instead. The ledger stores only the SHA-256 token digest, UTC reservation date and accounting data. A short exclusive lock protects each update, not the network call. A dead owner's lock can be retired after 30 seconds.

With the cap enabled, the server follows the specific run ID, reads its dataset, then checks authenticated [run metadata](https://docs.apify.com/api/v2/actor-run-get) after Apify's [roughly ten-second accounting delay](https://docs.apify.com/api/v2/actors-actor-runs). Only a matching successful run with accounted events and reported usageTotalUsd releases unused reserve. Failed, timed-out or uncertain runs retain their full reservation for that day. This is a local guard, not an account-wide billing guarantee.

Set `WANDERSPORT_MCP_LEDGER_PATH` to the same absolute filename for all clients. By default it is `wandersport-b2b-mcp/daily-spend.json` under the user's cache (Library/Caches on macOS, XDG_CACHE_HOME or ~/.cache on Linux). Use a private, persistent local directory with hard links and directory sync. In Docker, mount the whole directory read-write for the node user, not just one file. Keep the base file and adjacent immutable revisions together; history grows with use. Deleting, rolling back or evicting storage can reset protection. Separate volumes, tokens, machines or clients with different limits do not enforce one shared allowance.

Website Redesign Lead Scorer's verified build 1.2.1 identifies paid advertising pixel tags (evidence of installed tags, not actual ad spend) and three-state form markup evidence: `WORKING_HANDLER`, `BROKEN`, `UNKNOWN_JS`. For an agency workflow, see [Agency Redesign Lead Machine](https://github.com/Wandersport/agency-redesign-lead-machine).

## Install from source

Node.js 22+ and npm are required. With a local checkout, start at `npm ci`.

```sh
git clone https://github.com/Wandersport/wandersport-b2b-mcp.git
cd wandersport-b2b-mcp
npm ci
npm run build
npm test
```

Create a token in [Apify Integrations](https://console.apify.com/settings/integrations). Configure `APIFY_TOKEN` through your MCP client's secret or environment settings. The process reads the token only from its environment and sends it as a bearer header to the fixed Apify Actor endpoint. Do not include credentials in chat or commit client configuration containing tokens.

### Claude Desktop

Add to your Claude Desktop MCP configuration (replace the illustrative path and token placeholder locally, protecting the configuration file).

```json
{
  "mcpServers": {
    "wandersport-b2b": {
      "command": "node",
      "args": ["/path/to/wandersport-b2b-mcp/dist/index.js"],
      "env": { "APIFY_TOKEN": "YOUR_APIFY_TOKEN" }
    }
  }
}
```

### Cursor

Add to Cursor's MCP configuration (for example, `.cursor/mcp.json`). Set `APIFY_TOKEN` in the environment launching Cursor.

```json
{
  "mcpServers": {
    "wandersport-b2b": {
      "command": "node",
      "args": ["/path/to/wandersport-b2b-mcp/dist/index.js"],
      "env": { "APIFY_TOKEN": "${env:APIFY_TOKEN}" }
    }
  }
}
```

### Codex

Add to the local Codex `config.toml`. Replace the illustrative path with the absolute path to your built server. Set `APIFY_TOKEN` in the environment launching Codex using your local secret settings. The `env_vars` entry forwards the token by name, so no token value needs to be stored in TOML.

```toml
[mcp_servers.wandersport-b2b]
command = "node"
args = ["/path/to/wandersport-b2b-mcp/dist/index.js"]
env_vars = ["APIFY_TOKEN"]
tool_timeout_sec = 310
```

### VS Code

Add to `.vscode/mcp.json`. VS Code prompts for the masked input.

```json
{
  "servers": {
    "wandersport-b2b": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/wandersport-b2b-mcp/dist/index.js"],
      "env": { "APIFY_TOKEN": "${input:apify-token}" }
    }
  },
  "inputs": [
    {
      "type": "promptString",
      "id": "apify-token",
      "description": "Apify API token",
      "password": true
    }
  ]
}
```

### Docker

Build locally. The container runs as a non-root user and expects the token from the host environment.

```sh
docker build -t wandersport-b2b-mcp .
docker run --rm -i -e APIFY_TOKEN wandersport-b2b-mcp
```

For MCP clients, use `docker` as the command and `["run","--rm","-i","-e","APIFY_TOKEN","wandersport-b2b-mcp"]` as the arguments. Keep stdin open and avoid allocating a TTY.

## Example tool arguments

All tools expose strict JSON input schemas. Omitted Actor fields retain Actor-side defaults. Results are returned as JSON dataset arrays.

| Tool | Example arguments |
| --- | --- |
| Website audit | `{"urls":["https://example.com/"],"maxTotalChargeUsd":0.01}` |
| Company enrichment | `{"domains":["example.com"],"maxTotalChargeUsd":0.01}` |
| VS Code research | `{"searchQueries":["csv"],"maxResultsPerQuery":10,"maxTotalChargeUsd":0.06}` |
| GitHub research | `{"repositories":["modelcontextprotocol/typescript-sdk"],"maxTotalChargeUsd":0.02}` |
| Apify Store research | `{"search":"scraper","limit":10,"maxTotalChargeUsd":0.06}` |
| EU remote jobs | `{"keywords":["typescript","python"],"maxJobs":10,"maxTotalChargeUsd":0.05}` |

Audit only sites you are permitted to investigate. The GitHub Actor has an optional GitHub API token field; omit it for public unauthenticated requests. The jobs Actor can persist billed job IDs to a named seen store when `onlyNew` is enabled. Dataset text originates from external sources and should be treated as untrusted data.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Server does not start | Check Node.js 22+ and the absolute path to the built server. Run `npm run build` for a source installation. |
| Tools appear but calls fail with missing token | Set `APIFY_TOKEN` in the MCP client environment and restart the client. |
| Daily cap refuses a call | Check the shared ledger and reduce the requested charge limit if budget remains. |
| Request times out | Check Apify Console for an existing run before trying again, since another call can incur charges. |
| Ledger cannot be written | Check that the shared directory is persistent, writable and supports hard links. |

## Development

`npm test` runs offline mocked HTTP tests, stdio discovery and missing-token checks, registry schema validation and Dockerfile parsing. The source `server.json` is a template for the MCPB release. The workflow generates `release/server.json` with the actual SHA-256 of the bundle before publisher validation.

## Release v1.1.0

[![Release verification](https://github.com/Wandersport/wandersport-b2b-mcp/actions/workflows/release.yml/badge.svg)](https://github.com/Wandersport/wandersport-b2b-mcp/actions/workflows/release.yml)

The release workflow runs on the `v1.1.0` tag. To retry, dispatch the workflow on that same tag. It verifies existing release assets against the tagged commit and build provenance, uploads only absent assets and checks anonymous download before publishing through GitHub OIDC. A matching existing registry version is reused.

The MCPB contains compiled JavaScript and all production dependencies, requiring a Node.js 22+ runtime supplied by the host. MCPB-compatible clients can install the `.mcpb` asset and prompt for the Apify token. New GHCR packages default to private, so the public GitHub release asset is used for registry distribution. The Dockerfile remains usable for local builds.

Local release validation (after `npm ci` and `npm test`):

```sh
python3 scripts/build-bundle.py
python3 scripts/release-manifest.py release/wandersport-b2b-mcp.mcpb > release/server.json
mcp-publisher validate release/server.json
unzip -q release/wandersport-b2b-mcp.mcpb -d release/extracted
node scripts/smoke-bundle.mjs release/extracted/dist/index.js
```

## Need a custom integration or web app?
Explore [n8n lead automation ($350)](https://contra.com/s/LOP6NBr2-custom-n8n-ai-lead-qualification-and-follow-up-automation) or a [custom web app ($490)](https://contra.com/s/667AEWs6-replace-fragile-spreadsheets-and-manual-ops-with-one-coded-web-app).

## License

MIT, copyright 2026 Daniel Vazquez. Actor execution is billed separately by Apify.
