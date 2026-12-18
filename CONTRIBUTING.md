# Contributing

Contributions to the MCP wrapper are welcome. Use [GitHub Issues](https://github.com/Wandersport/wandersport-b2b-mcp/issues) to describe bugs or propose changes. For vulnerabilities, follow [SECURITY.md](SECURITY.md).

## Local development

Use Node.js 22 or later and npm. From a checkout run:

```sh
npm ci
npm test
```

The test command builds the TypeScript server and runs offline tests, including mocked HTTP calls, stdio discovery, registry schema validation and Dockerfile parsing. A real Apify token is unnecessary. Use synthetic examples and mocked responses when developing or reproducing bugs, avoiding paid Actor calls.

## Pull requests

- Keep changes scoped to the issue and explain the expected behavior.
- Add or update offline regression tests for behavior changes.
- Update the README and the Unreleased section of the changelog when user-facing behavior changes.
- Run npm test before opening a pull request and summarize the result.
- Remove credentials, private data and sensitive logs from all contributions.

The repository uses the [MIT license](LICENSE).
