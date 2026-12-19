# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.0] - 2026-12-19

### Added

- Optional daily spending cap shared by local processes using the same token and ledger. Each paid call reserves its maximum charge before starting. Unconfirmed charges keep their reservation.
- Concurrent process, stale lock, privacy, UTC rollover and run settlement checks.
- Project changelog, security reporting guidance, contribution guidelines and a bug report form.

### Changed

- Clarified Codex configuration and token handling in the README.

## [1.0.0] - 2026-12-18

### Added

- Initial TypeScript stdio MCP server with six Apify-backed research tools for website redesign leads, B2B firmographics, VS Code extensions, GitHub repositories, Apify Store opportunities and EU remote jobs.
- Strict input schemas, token-free tool discovery, environment-based Apify authentication and a per-run charge limit of up to $0.25.
- Credential redaction, request cancellation and timeout handling without automatic retries.
- Source installation, client configurations, local Docker support and a self-contained MCPB release for the MCP Registry.
- Offline tests and CI checks for Node.js 22 and 24.

Release date follows the GitHub publication timestamp in UTC (December 19 in Europe/Madrid).

[Unreleased]: https://github.com/Wandersport/wandersport-b2b-mcp/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/Wandersport/wandersport-b2b-mcp/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Wandersport/wandersport-b2b-mcp/releases/tag/v1.0.0
