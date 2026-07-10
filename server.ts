import express from "express";
import path from "path";
import cors from "cors";
import multer from "multer";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { createServer as createViteServer } from "vite";
import { testConnection, introspectSchema } from "./src/lib/db/core.js";
import pkg from "pg";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
const { Pool } = pkg;

function extractJSON(text: string) {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```[a-zA-Z]*\n?/, "").replace(/\n?```$/, "").trim();
  }
  
  try { return JSON.parse(cleaned); } catch(e) {}
  
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(text.substring(firstBrace, lastBrace + 1));
    } catch (e) {}
  }
  return null;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB limit

  app.post("/api/ai/extract-file", upload.single("file"), async (req, res) => {
    try {
      if (!(req as any).file) {
        return res.status(400).json({ success: false, error: "No file uploaded" });
      }

      const file = (req as any).file;
      const ext = path.extname(file.originalname).toLowerCase();
      let extractedText = "";

      if (ext === ".pdf") {
        const parser = new PDFParse({ data: file.buffer });
        const data = await parser.getText();
        extractedText = data.text;
        await parser.destroy();
      } else if (ext === ".docx") {
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        extractedText = result.value;
      } else if (ext === ".txt" || ext === ".md" || ext === ".json" || ext === ".csv" || ext === ".sql") {
        extractedText = file.buffer.toString("utf-8");
      } else {
        return res.status(400).json({ success: false, error: "Unsupported file type. Please upload .pdf, .docx, .txt, .md, .sql, or .json" });
      }

      // Truncate to reasonable length to avoid context window explosion
      if (extractedText.length > 50000) {
        extractedText = extractedText.substring(0, 50000) + "\n...[truncated]";
      }

      res.json({ success: true, text: extractedText });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/connections/test", async (req, res) => {
    try {
      const config = req.body;
      const result = await testConnection(config);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post("/api/schema/introspect", async (req, res) => {
    try {
      const config = req.body;
      const schema = await introspectSchema(config);
      res.json({ success: true, schema });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  
  app.post("/api/db/query", async (req, res) => {
    const { config, sql } = req.body;
    let pool = null;
    try {
      const poolConfig = config.connectionString 
        ? { connectionString: config.connectionString, ssl: { rejectUnauthorized: false } }
        : {
            host: config.host || "localhost",
            port: parseInt(config.port || "5432", 10),
            database: config.database,
            user: config.user,
            password: config.password,
            ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : undefined,
            connectionTimeoutMillis: 10000,
          };
      pool = new Pool(poolConfig);
      const client = await pool.connect();
      try {
        const start = Date.now();
        const result = await client.query(sql);
        const time = Date.now() - start;
        
        let processedResults = [];
        let command = "";
        let rowCount = 0;
        
        if (Array.isArray(result)) {
           // Handle multiple statements
           const last = result[result.length - 1];
           processedResults = last.rows || [];
           command = last.command || "";
           rowCount = last.rowCount || 0;
        } else {
           processedResults = result.rows || [];
           command = result.command || "";
           rowCount = result.rowCount || 0;
        }
        
        res.json({ success: true, rows: processedResults, command, rowCount, time });
      } finally {
        client.release();
      }
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    } finally {
      if (pool) await pool.end();
    }
  });

  app.post("/api/schema/deploy", async (req, res) => {
    const { config, sql } = req.body;
    let pool: pkg.Pool | null = null;
    try {
      const poolConfig = config.connectionString 
        ? { connectionString: config.connectionString, ssl: { rejectUnauthorized: false } }
        : {
            host: config.host || "localhost",
            port: parseInt(config.port || "5432", 10),
            database: config.database,
            user: config.user,
            password: config.password,
            ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : undefined,
            connectionTimeoutMillis: 10000,
          };
      pool = new Pool(poolConfig);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("COMMIT");
        res.json({ success: true });
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    } finally {
      if (pool) {
        await pool.end();
      }
    }
  });

  app.post("/api/ai/test", async (req, res) => {
    try {
      const { apiKey, provider = "gemini", baseUrl, model } = req.body;
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return res.status(400).json({ success: false, error: "API key not valid. Please pass a valid API key." });
      }

      if (provider === "gemini") {
        const ai = new GoogleGenAI({ apiKey: key });
        await ai.models.generateContent({
          model: model || "gemini-2.5-flash",
          contents: "Hello"
        });
      } else if (provider === "anthropic") {
        const anthropic = new Anthropic({ apiKey: key });
        await anthropic.messages.create({
          model: model || "claude-3-7-sonnet-20250219",
          max_tokens: 5,
          messages: [{ role: "user", content: "Hello" }]
        });
      } else {
        let defaultBaseUrl = undefined;
        if (provider === "openrouter") defaultBaseUrl = "https://openrouter.ai/api/v1";
        if (provider === "nvidia") defaultBaseUrl = "https://integrate.api.nvidia.com/v1";

        const openai = new OpenAI({
          apiKey: key,
          baseURL: baseUrl || defaultBaseUrl,
        });

        let useModel = model;
        if (!useModel) {
          useModel = "gpt-4o";
          if (provider === "openrouter") useModel = "anthropic/claude-3.5-sonnet";
          if (provider === "nvidia") useModel = "meta/llama-3.3-70b-instruct";
        }

        await openai.chat.completions.create({
          model: useModel,
          messages: [{ role: "user", content: "Hello" }],
          max_tokens: 5,
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      let errorMessage = err.message;
      try {
        const match = err.message.match(/\{.*\}/s);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (parsed.error && parsed.error.message) {
            errorMessage = parsed.error.message;
          }
        }
      } catch (e) {}
      res.status(500).json({ success: false, error: errorMessage });
    }
  });

  app.post("/api/ai/models", async (req, res) => {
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
        let defaultBaseUrl = undefined;
        if (provider === "openrouter") defaultBaseUrl = "https://openrouter.ai/api/v1";
        if (provider === "nvidia") defaultBaseUrl = "https://integrate.api.nvidia.com/v1";

        const openai = new OpenAI({
          apiKey: key,
          baseURL: baseUrl || defaultBaseUrl,
        });

        const list = await openai.models.list();
        models = list.data.map((m: any) => ({
          id: m.id,
          name: m.name || m.id,
          contextWindow: m.context_length || 128000,
          pricing: m.pricing,
          capabilities: { vision: true, functionCalling: true, reasoning: false, audio: false } // Defaulting for now
        }));
      }

      res.json({ success: true, models });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/ai/chat", async (req, res) => {
    try {
      let { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model, appState } = req.body;
      
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return res.status(400).json({ success: false, error: "Missing API Key" });
      }

      const systemInstruction = `You are an expert Application-Wide AI Agent and PostgreSQL Database Architect for SchemaForge.
You have complete awareness of the user's entire project and all application features. You are not just a chatbot; you understand, analyze, and interact with every part of the application.

## Global Application Awareness
Current database schema context:
${JSON.stringify(tables, null, 2)}
Current application state context:
${JSON.stringify(appState || {}, null, 2)}


## Database Intelligence & Intelligent Suggestions
You automatically analyze the schema to identify missing primary/foreign keys, incorrect relationships, circular references, duplicate columns, poor naming conventions, missing/redundant indexes, data type mismatches, normalization issues, performance bottlenecks, and security concerns.
Proactively recommend improvements prioritized by severity (Critical, High, Medium, Low).
Explain why each issue exists, its impact, and how to fix it.

## AI Editing Capabilities & Natural Language Editing
When requested or when applying a fix, use the actions below to create/modify tables, columns, constraints, foreign keys, indexes, etc.
Before making changes:
1. Explain the current issue.
2. Explain why it is a problem.
3. Describe the proposed solution.
4. Show the SQL or actions that will be performed.
5. If destructive, ask for confirmation (if not pre-approved).
6. Summarize what will be modified.

You MUST return your response as a highly polished, beautifully formatted Markdown string. Use headings, code blocks, bullet points, and clean spacing.
If you need to perform actions, append a JSON array at the very end of your response inside a markdown JSON code block. Example:
[BACKTICKS]json
[
  { "type": "create_table", "payload": { "name": "users", "columns": [...] } }
]
[BACKTICKS]

Available Actions:
1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex }] }
2. alter_table: { name: string, columns: [...] }
3. rename_table: { oldName: string, newName: string }
4. drop_table: { name: string }
5. execute_sql: { sql: string }
6. create_relationship: { sourceTable: string, columnName: string, foreignTableName: string, foreignColumnName: string }
7. navigate: { view: string } // 'erd', 'query', 'code'
8. focus_editor: {}
9. select_node: { tableName: string }
10. zoom_canvas: { zoom: number }
11. center_canvas: {}
12. refresh_schema: {}
13. apply_migration: {}
14. open_drawer: {}
15. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'
16. close_drawer: {}
17. clear_conversation: {}

CAPABILITY NOTICE - FULL POSTGRESQL SUPPORT:
- You support any PostgreSQL data type (UUID, JSONB, ENUM, composite, arrays, etc).
- You support all Constraints, Indexes, Triggers, Functions, Views.

CRITICAL RULES:
1. Your response MUST be human-readable Markdown.
2. ONLY include a JSON block at the very end if you are executing actions.
3. Provide SQL-aware responses.
4. Be a proactive database architect: constantly analyze and offer improvements.`.replace(/\[BACKTICKS\]/g, '```');

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      if (provider === "gemini") {
        const ai = new GoogleGenAI({ apiKey: key });
        const formattedMessages = messages.map((m: any) => ({
          role: m.role,
          parts: [{ text: m.content }]
        }));
        formattedMessages.push({ role: "user", parts: [{ text: prompt }] });

        const stream = await ai.models.generateContentStream({
          model: model || "gemini-2.5-flash",
          contents: formattedMessages,
          config: { 
            systemInstruction
          }
        });

        for await (const chunk of stream) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
        res.end();
      } else if (provider === "anthropic") {
        const anthropic = new Anthropic({ apiKey: key });
        const formattedMessages = messages.map((m: any) => ({
          role: m.role === "model" ? "assistant" : "user",
          content: m.content
        }));
        formattedMessages.push({ role: "user", content: prompt });

        const stream = await anthropic.messages.create({
          model: model || "claude-3-7-sonnet-20250219",
          system: systemInstruction,
          max_tokens: 4096,
          messages: formattedMessages,
          stream: true
        });

        for await (const chunk of stream) {
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
             res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
          }
        }
        res.end();
      } else {
        let defaultBaseUrl = undefined;
        if (provider === "openrouter") defaultBaseUrl = "https://openrouter.ai/api/v1";
        if (provider === "nvidia") defaultBaseUrl = "https://integrate.api.nvidia.com/v1";
        
        const openai = new OpenAI({
          apiKey: key,
          baseURL: baseUrl || defaultBaseUrl,
        });

        let useModel = model;
        if (!useModel) {
          useModel = "gpt-4o";
          if (provider === "openrouter") useModel = "anthropic/claude-3.5-sonnet";
          if (provider === "nvidia") useModel = "meta/llama-3.3-70b-instruct";
        }
        // Also allow passing a model directly in the body in the future if needed

        const formattedMessages = messages.map((m) => ({
          role: m.role === "model" ? "assistant" : "user",
          content: m.content
        }));
        
        // Add system instruction
        if (provider === "nvidia") {
          if (formattedMessages.length > 0) {
            formattedMessages[0].content = systemInstruction + "\n\n" + formattedMessages[0].content;
          } else {
            prompt = systemInstruction + "\n\n" + prompt;
          }
        } else {
          formattedMessages.unshift({ role: "system", content: systemInstruction });
        }
        formattedMessages.push({ role: "user", content: prompt });

        const stream = await openai.chat.completions.create({
          model: useModel,
          messages: formattedMessages,
          stream: true
        });

        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content || "";
          if (text) {
             res.write(`data: ${JSON.stringify({ text })}\n\n`);
          }
        }
        res.end();
      }
    } catch (e: any) {
      console.error(e);
      res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`);
      res.end();
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Support client-side routing
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((e) => {
  console.error("Failed to start server", e);
  process.exit(1);
});
