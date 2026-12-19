# Security policy

## Versions

Check the [latest published release](https://github.com/Wandersport/wandersport-b2b-mcp/releases/latest) before reporting.
Include the version or commit you tested when reporting a vulnerability. There is no published support lifetime or response-time commitment.

## Reporting vulnerabilities

Use the repository's [Security tab](https://github.com/Wandersport/wandersport-b2b-mcp/security). If private vulnerability reporting is enabled, use the private reporting option there. If it is unavailable, use [GitHub Issues](https://github.com/Wandersport/wandersport-b2b-mcp/issues) to request a private reporting channel without sharing vulnerability details.

Include the affected version, potential impact, and minimal reproduction steps in a private report. Use synthetic data and mocked HTTP responses wherever possible. Keep tokens, personal data, customer data and exploitable details out of public issues and pull requests.

## Safe operation

- Supply APIFY_TOKEN through a local secret or environment setting. Revoke and replace any exposed token through [Apify Integrations](https://console.apify.com/settings/integrations).
- Treat returned dataset content as untrusted external input.
- Tool discovery does not require credentials or start Actor runs. Tool calls can incur Apify charges and the per-run limit is at most $0.25.
- Check Apify Console for run status and charges before retrying a failed or cancelled call. The wrapper does not automatically retry requests.
- Use only authorized targets and avoid supplying sensitive information in Actor inputs.
