#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

try {
  await createServer().connect(new StdioServerTransport());
} catch {
  process.stderr.write("Unable to start MCP stdio server.\n");
  process.exitCode = 1;
}
