import type { ConnectionConfig, IntrospectResult, SchemaTable } from "../types/schema";

const API_BASE = "/api";

async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

export function testDbConnection(config: ConnectionConfig) {
  return postJSON<{ success: boolean; error?: string; version?: string }>(
    "/connections/test",
    config,
  );
}

export function introspectDbSchema(config: ConnectionConfig): Promise<IntrospectResult> {
  return postJSON<IntrospectResult>("/schema/introspect", config);
}

export function deploySchema(config: ConnectionConfig, sql: string) {
  return postJSON<{ success: boolean; error?: string }>("/schema/deploy", { config, sql });
}

export function runQuery(config: ConnectionConfig | null, sql: string) {
  return postJSON<{
    success: boolean;
    error?: string;
    rows: any[];
    command?: string;
    rowCount?: number;
    time?: number;
  }>("/db/query", { config, sql });
}

/**
 * Full deployment pipeline:
 *   generate SQL from the draft schema → execute in a transaction on the
 *   live DB → re-introspect so the ERD reflects reality.
 */
export async function deployAndSync(
  config: ConnectionConfig,
  sql: string,
): Promise<{
  ok: boolean;
  error?: string;
  tables?: SchemaTable[];
}> {
  const deployResult = await deploySchema(config, sql);
  if (!deployResult.success) {
    return { ok: false, error: deployResult.error || "Deploy failed" };
  }
  const intro = await introspectDbSchema(config);
  if (intro.success && intro.schema) {
    return { ok: true, tables: intro.schema.tables };
  }
  // Deployed fine but sync failed — still a success for the user
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* AI                                                                  */
/* ------------------------------------------------------------------ */

export interface ChatRequest {
  prompt: string;
  tables: unknown[];
  apiKey: string;
  provider: string;
  model?: string;
  baseUrl?: string;
  messages: { role: "user" | "model"; content: string }[];
  appState?: Record<string, unknown>;
}

export interface StreamCallbacks {
  onText?: (fullText: string) => void;
  onUsage?: (usage: { promptTokens: number; completionTokens: number; totalTokens: number; cost?: number }) => void;
  onError?: (message: string) => void;
}

/**
 * Streams an AI chat response over SSE and returns the complete text.
 * Normalizes the wire protocol ({text}|{usage}|{error} frames).
 */
export async function streamChat(body: ChatRequest, callbacks: StreamCallbacks): Promise<string> {
  const response = await fetch(`${API_BASE}/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  // Error responses are plain JSON (missing key, validation error, provider
  // 500) — not SSE frames. Without this they read as an empty answer.
  if (!response.ok) {
    let message = `Chat request failed (${response.status})`;
    try {
      const data = await response.json();
      const detail = data?.error ?? data?.detail;
      if (typeof detail === "string" && detail.trim()) message = detail;
    } catch {
      /* body was not JSON — keep the status message */
    }
    throw new Error(message);
  }
  if (!response.body) throw new Error("No response body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? ""; // keep incomplete frame for next chunk

    for (const frame of frames) {
      if (!frame.startsWith("data: ")) continue;
      try {
        const data = JSON.parse(frame.slice(6));
        if (data.error) {
          callbacks.onError?.(data.error);
          return fullText;
        }
        if (data.text) {
          fullText += data.text;
          callbacks.onText?.(fullText);
        }
        if (data.usage) callbacks.onUsage?.(data.usage);
      } catch {
        // incomplete JSON — wait for more chunks
      }
    }
  }

  return fullText;
}

/** Extracts text content from an uploaded document for AI context. */
export async function extractFileText(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/ai/extract-file`, {
    method: "POST",
    body: formData,
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || "Failed to parse file");
  return data.text as string;
}
