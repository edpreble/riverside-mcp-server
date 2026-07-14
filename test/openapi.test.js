import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("OpenAPI contains every documented operation", async () => {
  const yaml = await readFile(new URL("../openapi.yaml", import.meta.url), "utf8");
  const operations = [...yaml.matchAll(/^\s+operationId:\s+(\w+)$/gm)].map((m) => m[1]);
  assert.equal(operations.length, 16);
  assert.equal(new Set(operations).size, 16);
  for (const expected of ["listWorkspace", "listRecordings", "getRecording", "deleteRecording", "listExports", "getExport", "deleteExport", "downloadFile", "downloadTranscription", "downloadExport", "createWebinarRegistrant", "getWebinarRegistrants", "listEdits", "createTimelineExport", "getTimelineExport", "downloadTimeline"]) {
    assert.ok(operations.includes(expected), `missing ${expected}`);
  }
});
