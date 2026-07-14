import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("stdio server initializes and advertises all MCP tools", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
    env: { ...process.env, RIVERSIDE_API_KEY: "test-key" },
  });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 16);
    assert.ok(tools.some((tool) => tool.name === "list_workspace"));
    assert.ok(tools.some((tool) => tool.name === "download_timeline"));
    const deletion = tools.find((tool) => tool.name === "delete_export");
    assert.equal(deletion?.annotations?.destructiveHint, true);
  } finally {
    await client.close();
  }
});
