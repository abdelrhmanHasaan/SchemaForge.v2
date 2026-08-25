import type { Response } from "express";

/** Initializes Server-Sent Events headers on an express response. */
export function initSSE(res: Response): void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
}

/** Writes a single SSE `data:` frame. */
export function sseWrite(res: Response, payload: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

/** Writes an error frame and closes the stream. */
export function sseError(res: Response, message: string): void {
  sseWrite(res, { error: message });
  res.end();
}
