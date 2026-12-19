import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'bundle-smoke', version: '1.0.0' });
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [resolve(process.argv[2])],
    env: { APIFY_TOKEN: '' },
    stderr: 'pipe',
  }));
  assert.equal(client.getServerVersion().version, '1.1.0');
  assert.equal((await client.listTools()).tools.length, 6);
  assert.equal((await client.callTool({ name: 'audit_website_redesign', arguments: {} })).isError, true);
} finally {
  await client.close();
}
