# Wandersport B2B Research MCP Server

Find website redesign leads, enrich B2B company firmographics, discover VS Code extension and Apify Store opportunities, analyze GitHub repositories, and monitor EU remote tech jobs from an MCP client.

This free MIT-licensed TypeScript stdio wrapper invokes Daniel Vazquez's six paid Apify Actors using your own Apify account. Tool discovery works without a token. The npm package and MCP registry entry are planned releases.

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

Website Redesign Lead Scorer's verified build 1.2.1 identifies paid advertising pixel tags (evidence of installed tags, not actual ad spend) and three-state form markup evidence: `WORKING_HANDLER`, `BROKEN`, `UNKNOWN_JS`. For an agency workflow, see [Agency Redesign Lead Machine](https://github.com/Wandersport/agency-redesign-lead-machine).

## Install from source

Node.js 22+ and npm are required. The clone command is for the planned source repository once available. With a local checkout, start at `npm ci`.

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

Add to the local Codex `config.toml`, with `APIFY_TOKEN` available in the launching environment.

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

## Development

`npm test` runs offline mocked HTTP tests, stdio discovery and missing-token checks, registry schema validation and Dockerfile parsing. The MCP registry metadata in `server.json` describes the planned npm release; publishing is a separate operation.

## License

MIT, copyright 2026 Daniel Vazquez. Actor execution is billed separately by Apify.
