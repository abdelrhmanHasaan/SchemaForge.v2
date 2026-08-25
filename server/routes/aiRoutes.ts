import { Router } from "express";
import multer from "multer";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { buildSystemInstruction } from "../prompts.js";
import { initSSE, sseWrite, sseError } from "../utils/sse.js";

export const aiRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

interface ChatBody {
  prompt?: string;
  tables?: unknown[];
  apiKey?: string;
  provider?: string;
  baseUrl?: string;
  messages?: { role: "user" | "assistant" | "system" | "model"; content: string }[];
  model?: string;
  appState?: Record<string, unknown>;
}

const DEFAULT_BASE_URLS: Record<string, string | undefined> = {
  openrouter: "https://openrouter.ai/api/v1",
  nvidia: "https://integrate.api.nvidia.com/v1",
};

function resolveOpenAIModel(provider: string, model?: string): string {
  if (model) return model;
  if (provider === "openrouter") return "anthropic/claude-3.5-sonnet";
  if (provider === "nvidia") return "meta/llama-3.3-70b-instruct";
  return "gpt-4o";
}

/** Extracts a readable error message from provider API errors. */
function extractProviderError(err: any): string {
  try {
    const match = err?.message?.match(/\{.*\}/s);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed?.error?.message) return parsed.error.message;
    }
  } catch {}
  return err?.message || "Unknown provider error";
}

/* ------------------------------------------------------------------ */
/* File extraction — feeds documents into the AI chat as context       */
/* ------------------------------------------------------------------ */
aiRouter.post("/ai/extract-file", upload.single("file"), async (req, res) => {
  try {
    const file = (req as any).file;
    if (!file) {
      return res.status(400).json({ success: false, error: "No file uploaded" });
    }

    const ext = file.originalname.toLowerCase().split(".").pop();
    let extractedText = "";

    if (ext === "pdf") {
      const parser = new PDFParse({ data: file.buffer });
      const data = await parser.getText();
      extractedText = data.text;
      await parser.destroy();
    } else if (ext === "docx") {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      extractedText = result.value;
    } else if (["txt", "md", "json", "csv", "sql"].includes(ext)) {
      extractedText = file.buffer.toString("utf-8");
    } else {
      return res.status(400).json({
        success: false,
        error: "Unsupported file type. Please upload .pdf, .docx, .txt, .md, .sql, or .json",
      });
    }

    // Truncate to avoid context-window explosion
    if (extractedText.length > 50000) {
      extractedText = extractedText.substring(0, 50000) + "\n...[truncated]";
    }

    res.json({ success: true, text: extractedText });
  } catch (e: any) {
    res.status(500).json({ success: false, error: e.message });
  }
});

/* ------------------------------------------------------------------ */
/* Provider connectivity test                                          */
/* ------------------------------------------------------------------ */
aiRouter.post("/ai/test", async (req, res) => {
  try {
    const { apiKey, provider = "gemini", baseUrl, model } = req.body;
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      return res.status(400).json({ success: false, error: "API key not valid. Please pass a valid API key." });
    }

    if (provider === "gemini") {
      const ai = new GoogleGenAI({ apiKey: key });
      await ai.models.generateContent({ model: model || "gemini-2.5-flash", contents: "Hello" });
    } else if (provider === "anthropic") {
      const anthropic = new Anthropic({ apiKey: key });
      await anthropic.messages.create({
        model: model || "claude-3-7-sonnet-20250219",
        max_tokens: 5,
        messages: [{ role: "user", content: "Hello" }],
      });
    } else {
      const openai = new OpenAI({ apiKey: key, baseURL: baseUrl || DEFAULT_BASE_URLS[provider] });
      await openai.chat.completions.create({
        model: resolveOpenAIModel(provider, model),
        messages: [{ role: "user", content: "Hello" }],
        max_tokens: 5,
      });
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: extractProviderError(err) });
  }
});

/* ------------------------------------------------------------------ */
/* Model listing                                                       */
/* ------------------------------------------------------------------ */
aiRouter.post("/ai/models", async (req, res) => {
  try {
    const { apiKey, provider = "gemini", baseUrl } = req.body;
    const key = apiKey || process.env.GEMINI_API_KEY;
    let models: any[] = [];

    if (provider === "gemini") {
      models = [
        { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", contextWindow: 1048576, capabilities: { vision: true, functionCalling: true, reasoning: false, audio: true } },
        { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", contextWindow: 2097152, capabilities: { vision: true, functionCalling: true, reasoning: true, audio: true } },
      ];
    } else if (provider === "anthropic") {
      models = [
        { id: "claude-3-7-sonnet-20250219", name: "Claude 3.7 Sonnet", contextWindow: 200000, capabilities: { vision: true, functionCalling: true, reasoning: true, audio: false } },
        { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", contextWindow: 200000, capabilities: { vision: false, functionCalling: true, reasoning: false, audio: false } },
      ];
    } else if (provider === "openrouter" || provider === "openai" || provider === "nvidia") {
      const openai = new OpenAI({ apiKey: key, baseURL: baseUrl || DEFAULT_BASE_URLS[provider] });
      const list = await openai.models.list();
      models = list.data.map((m: any) => ({
        id: m.id,
        name: m.name || m.id,
        contextWindow: m.context_length || 128000,
        pricing: m.pricing,
        capabilities: { vision: true, functionCalling: true, reasoning: false, audio: false },
      }));
    }

    res.json({ success: true, models });
  } catch (err: any) {
    res.status(500).json({ success: false, error: extractProviderError(err) });
  }
});

/* ------------------------------------------------------------------ */
/* Streaming chat — normalizes Gemini / Anthropic / OpenAI-compatible  */
/* providers into one SSE protocol: {text} | {usage} | {error} frames. */
/* ------------------------------------------------------------------ */
aiRouter.post("/ai/chat", async (req, res) => {
  const body = req.body as ChatBody;
  const {
    prompt,
    tables,
    apiKey,
    provider = "gemini",
    baseUrl,
    messages,
    model,
    appState,
  } = body;

  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) return sseError(res, "Missing API Key");

  const systemInstruction = buildSystemInstruction(tables || [], appState);

  // Collapse consecutive same-role messages (NVIDIA enforces strict alternation)
  const allMessages = [...(messages || []), { role: "user" as const, content: prompt || "" }]
    .filter((m) => m.content)
    .reduce<{ role: string; content: string }[]>((acc, curr) => {
      if (acc.length > 0 && acc[acc.length - 1].role === curr.role) {
        acc[acc.length - 1].content += "\n\n" + curr.content;
      } else {
        acc.push({ ...curr });
      }
      return acc;
    }, []);

  initSSE(res);

  try {
    if (provider === "gemini") {
      const ai = new GoogleGenAI({ apiKey: key });
      const stream = await ai.models.generateContentStream({
        model: model || "gemini-2.5-flash",
        contents: allMessages.map((m) => ({
          role: m.role === "model" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: { systemInstruction, maxOutputTokens: 8192 },
      });

      for await (const chunk of stream) {
        if (chunk.text) sseWrite(res, { text: chunk.text });
        if (chunk.usageMetadata) {
          const p = chunk.usageMetadata.promptTokenCount ?? 0;
          const c = chunk.usageMetadata.candidatesTokenCount ?? 0;
          sseWrite(res, {
            usage: {
              promptTokens: p,
              completionTokens: c,
              totalTokens: p + c,
              cost: (p / 1_000_000) * 0.075 + (c / 1_000_000) * 0.3,
            },
          });
        }
      }
      return res.end();
    }

    if (provider === "anthropic") {
      const anthropic = new Anthropic({ apiKey: key });
      const stream = await anthropic.messages.create({
        model: model || "claude-3-7-sonnet-20250219",
        system: systemInstruction,
        max_tokens: 8192,
        messages: allMessages.map((m) => ({
          role: m.role === "model" ? ("assistant" as const) : ("user" as const),
          content: m.content,
        })),
        stream: true,
      });

      let promptTokens = 0;
      let completionTokens = 0;
      for await (const chunk of stream) {
        if (chunk.type === "message_start" && chunk.message.usage) {
          promptTokens = chunk.message.usage.input_tokens;
        }
        if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
          sseWrite(res, { text: chunk.delta.text });
        }
        if (chunk.type === "message_delta" && chunk.usage) {
          completionTokens = chunk.usage.output_tokens;
          sseWrite(res, {
            usage: {
              promptTokens,
              completionTokens,
              totalTokens: promptTokens + completionTokens,
              cost: (promptTokens / 1_000_000) * 3.0 + (completionTokens / 1_000_000) * 15.0,
            },
          });
        }
      }
      return res.end();
    }

    // OpenAI-compatible (openai / openrouter / nvidia)
    const openai = new OpenAI({ apiKey: key, baseURL: baseUrl || DEFAULT_BASE_URLS[provider] });
    const useModel = resolveOpenAIModel(provider, model);

    const formattedMessages = allMessages.map((m) => ({
      role: (m.role === "model" ? "assistant" : m.role) as "assistant" | "user" | "system",
      content: m.content,
    }));

    // NVIDIA NIM rejects standalone system messages — prepend to first user turn
    if (provider === "nvidia") {
      if (formattedMessages.length > 0) {
        formattedMessages[0].content = systemInstruction + "\n\n" + formattedMessages[0].content;
      }
    } else {
      formattedMessages.unshift({ role: "system", content: systemInstruction });
    }

    const isNvidia = provider === "nvidia";
    const stream = await openai.chat.completions.create({
      model: useModel,
      messages: formattedMessages,
      stream: true,
      max_tokens: isNvidia ? 4096 : 8192,
      ...(isNvidia ? {} : { stream_options: { include_usage: true } }),
    });

    for await (const chunk of stream) {
      const text = chunk.choices?.[0]?.delta?.content || "";
      if (text) sseWrite(res, { text });
      if (chunk.usage) {
        const p = chunk.usage.prompt_tokens;
        const c = chunk.usage.completion_tokens;
        sseWrite(res, {
          usage: {
            promptTokens: p,
            completionTokens: c,
            totalTokens: p + c,
            cost: (p / 1_000_000) * 2.5 + (c / 1_000_000) * 10.0,
          },
        });
      }
    }
    res.end();
  } catch (e: any) {
    console.error("[ai/chat]", e);
    if (!res.writableEnded) sseError(res, e.message);
  }
});
