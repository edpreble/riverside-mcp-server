#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { RiversideClient, RiversideError, query } from "./client.js";

const apiKey = process.env.RIVERSIDE_API_KEY;
if (!apiKey) {
  console.error("RIVERSIDE_API_KEY is required");
  process.exit(1);
}

const client = new RiversideClient(apiKey);
const server = new McpServer({ name: "riverside-mcp-server", version: "1.0.0" });
const text = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });
const call = async (fn: () => Promise<unknown>) => {
  try { return text(await fn()); }
  catch (error) {
    const detail = error instanceof RiversideError ? { status: error.status, error: error.body } : { error: String(error) };
    return { ...text(detail), isError: true };
  }
};
const destructive = { destructiveHint: true, idempotentHint: true };
const readonly = { readOnlyHint: true, idempotentHint: true };

server.registerTool("list_workspace", { description: "List productions, studios, and projects in the Riverside workspace.", inputSchema: {}, annotations: readonly }, () => call(() => client.request("/productions")));
server.registerTool("list_recordings", { description: "List Riverside recordings with optional workspace, date, and page filters.", inputSchema: { studioId: z.string().optional(), projectId: z.string().optional(), start_date: z.string().optional(), end_date: z.string().optional(), page: z.number().int().min(0).optional() }, annotations: readonly }, (a) => call(() => client.request(`/recordings${query(a)}`)));
server.registerTool("get_recording", { description: "Get a recording including tracks, files, and transcription details.", inputSchema: { recordingId: z.string() }, annotations: readonly }, ({ recordingId }) => call(() => client.request(`/recordings/${encodeURIComponent(recordingId)}`)));
server.registerTool("delete_recording", { description: "Soft-delete a recording and its associated tracks and files. This is destructive.", inputSchema: { recordingId: z.string(), confirm: z.literal(true).describe("Must be true to confirm deletion") }, annotations: destructive }, ({ recordingId }) => call(() => client.request(`/recordings/${encodeURIComponent(recordingId)}`, { method: "DELETE" })));

server.registerTool("list_exports", { description: "List exported Riverside media with optional filters.", inputSchema: { studioId: z.string().optional(), projectId: z.string().optional(), start_date: z.string().optional(), end_date: z.string().optional(), page: z.number().int().min(1).optional() }, annotations: readonly }, (a) => call(() => client.request(`/exports${query(a)}`)));
server.registerTool("get_export", { description: "Get details for a Riverside export.", inputSchema: { exportId: z.string() }, annotations: readonly }, ({ exportId }) => call(() => client.request(`/exports/${encodeURIComponent(exportId)}`)));
server.registerTool("delete_export", { description: "Permanently delete a Riverside export. This cannot be undone.", inputSchema: { exportId: z.string(), confirm: z.literal(true).describe("Must be true to confirm permanent deletion") }, annotations: destructive }, ({ exportId }) => call(() => client.request(`/exports/${encodeURIComponent(exportId)}`, { method: "DELETE" })));

server.registerTool("download_file", { description: "Download a Riverside track file to the configured local download directory.", inputSchema: { fileId: z.string(), fileName: z.string().optional() } }, ({ fileId, fileName }) => call(() => client.download(`/download/file/${encodeURIComponent(fileId)}`, fileName)));
server.registerTool("download_transcription", { description: "Download a recording transcription as SRT or TXT.", inputSchema: { recordingId: z.string(), type: z.enum(["srt", "txt"]), fileName: z.string().optional() } }, ({ recordingId, type, fileName }) => call(() => client.download(`/download/transcription/${encodeURIComponent(recordingId)}${query({ type, fileName })}`, fileName ? `${fileName}.${type}` : undefined)));
server.registerTool("download_export", { description: "Download an exported video or audio file.", inputSchema: { exportId: z.string(), fileName: z.string().optional() } }, ({ exportId, fileName }) => call(() => client.download(`/download/export/${encodeURIComponent(exportId)}`, fileName)));

server.registerTool("create_webinar_registrant", { description: "Register a participant for a Riverside webinar event.", inputSchema: { eventId: z.string(), email: z.string().email(), first_name: z.string(), last_name: z.string(), custom_fields: z.record(z.unknown()).optional() } }, ({ eventId, ...body }) => call(() => client.request(`/events/${encodeURIComponent(eventId)}/registrants`, { method: "POST", body: JSON.stringify(body) })));
server.registerTool("get_webinar_registrants", { description: "List webinar registrants with cursor pagination, filtering, and sorting.", inputSchema: { eventId: z.string(), limit: z.number().int().min(1).max(500).optional(), cursor: z.string().optional(), sort: z.enum(["registeredAt", "email", "name"]).optional(), order: z.enum(["asc", "desc"]).optional(), approved: z.boolean().optional(), participated: z.boolean().optional(), search: z.string().optional(), updated_after: z.string().optional() }, annotations: readonly }, ({ eventId, ...params }) => call(() => client.request(`/events/${encodeURIComponent(eventId)}/registrants${query(params)}`)));

server.registerTool("list_edits", { description: "List Riverside edits (clips) with optional filters.", inputSchema: { studioId: z.string().optional(), projectId: z.string().optional(), start_date: z.string().optional(), end_date: z.string().optional(), page: z.number().int().min(1).optional() }, annotations: readonly }, (a) => call(() => client.request(`/edits${query(a)}`)));
server.registerTool("create_timeline_export", { description: "Queue an XML or AAF editing-timeline export for an edit.", inputSchema: { clipId: z.string(), target: z.enum(["premiere_pro", "final_cut_pro", "pro_tools"]), include_comments_markers_chapters: z.boolean() } }, ({ clipId, ...body }) => call(() => client.request(`/edits/${encodeURIComponent(clipId)}/timeline`, { method: "POST", body: JSON.stringify(body) })));
server.registerTool("get_timeline_export", { description: "Get timeline export status. Poll until done or failed.", inputSchema: { timelineId: z.string() }, annotations: readonly }, ({ timelineId }) => call(() => client.request(`/timelines/${encodeURIComponent(timelineId)}`)));
server.registerTool("download_timeline", { description: "Download a completed timeline export ZIP.", inputSchema: { timelineId: z.string(), fileName: z.string().optional() } }, ({ timelineId, fileName }) => call(() => client.download(`/download/timeline/${encodeURIComponent(timelineId)}`, fileName || `${timelineId}.zip`)));

await server.connect(new StdioServerTransport());
