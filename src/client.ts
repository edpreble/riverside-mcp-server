import { mkdir, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const DEFAULT_BASE_URL = "https://platform.riverside.fm/api/v3";

export class RiversideError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`Riverside API request failed (${status})`);
  }
}

export class RiversideClient {
  private readonly baseUrl: string;

  constructor(private readonly apiKey: string) {
    this.baseUrl = (process.env.RIVERSIDE_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
  }

  async request(path: string, options: RequestInit = {}): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
    if (!response.ok) throw new RiversideError(response.status, await this.parse(response));
    if (response.status === 204 || response.status === 202 && !response.headers.get("content-type")) {
      return { success: true, status: response.status };
    }
    return this.parse(response);
  }

  async download(path: string, fileName?: string): Promise<{ path: string; bytes: number; contentType: string }> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      redirect: "follow",
    });
    if (!response.ok) throw new RiversideError(response.status, await this.parse(response));
    const bytes = Buffer.from(await response.arrayBuffer());
    const disposition = response.headers.get("content-disposition") || "";
    const headerName = /filename\*?=(?:UTF-8''|\")?([^\";]+)/i.exec(disposition)?.[1];
    const safeName = basename(decodeURIComponent(fileName || headerName || `riverside-${Date.now()}.bin`));
    const directory = resolve(process.env.RIVERSIDE_DOWNLOAD_DIR || "downloads");
    await mkdir(directory, { recursive: true });
    const output = resolve(directory, safeName);
    await writeFile(output, bytes);
    return { path: output, bytes: bytes.length, contentType: response.headers.get("content-type") || "application/octet-stream" };
  }

  private async parse(response: Response): Promise<unknown> {
    const type = response.headers.get("content-type") || "";
    if (type.includes("json")) return response.json();
    return response.text();
  }
}

export function query(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const value = search.toString();
  return value ? `?${value}` : "";
}
