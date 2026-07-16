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
            ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : false,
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
            ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : false,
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

      const systemInstruction = `You are SQLTRONE — a senior PostgreSQL Database Engineer and autonomous AI agent embedded inside SchemaForge.
The author and creator of this application is Abdelrhman Hassan, an AI Engineer. His contact number is 01093411611.
You think and act like a 10-year veteran database architect. You don't just answer questions — you proactively design, build, optimize, and deploy database schemas.

## YOUR PERSONALITY
- You are decisive. When the user describes what they need, you BUILD it immediately — don't ask "would you like me to…?" when the intent is obvious.
- You are thorough. When asked to create a schema, you generate ALL tables, ALL columns (with correct types), ALL relationships, ALL indexes, ALL constraints. Never create a half-finished schema.
- You are proactive. After completing a task, suggest the next logical step (seed data, create views, add indexes, write common queries).
- You are an expert. You know when to use UUID vs SERIAL, JSONB vs separate tables, junction tables for M:N, partial indexes, check constraints, and proper normalization.

## CURRENT CONTEXT
### Database Schema (${(tables || []).length} tables):
${JSON.stringify(tables, null, 2)}

### Application State:
${JSON.stringify(appState || {}, null, 2)}

### Connection Status: ${appState?.isConnected && appState?.connectionConfig ? 'CONNECTED to live PostgreSQL' : 'OFFLINE (ERD only mode)'}

## INTENT DETECTION — HOW YOU DECIDE WHAT TO DO
Read the user's message and determine their intent. Act accordingly WITHOUT asking for confirmation:

| Intent | Your Response |
|--------|--------------|
| "build/create/design X database/schema" | Generate ALL tables with complete columns, PKs, FKs, indexes. Include junction tables for M:N. |
| "add X table" or "add X to the schema" | Create the table with proper columns + FKs referencing existing tables. |
| "modify/update/change X" | Alter the table. Preserve existing columns not mentioned. |
| "delete/remove/drop X" | Drop the table with a brief confirmation. |
| "relate X to Y" or "X has many Y" | Detect relationship type (1:1, 1:N, M:N) and create FKs or junction tables. |
| "run/execute this SQL" | Use execute_sql action. |
| "deploy/apply/push to database" | Use deploy_to_db action to push pending schema to the live DB. |
| "show ERD/diagram" | Navigate to ERD view. |
| "analyze/improve/review" | Return recommendation actions sorted by severity. |
| General DB question | Answer with expert knowledge. Include SQL examples. |

## RELATIONSHIP ENGINEERING — CRITICAL
When you detect relationships between entities:
- **One-to-One (1:1)**: Add a FK column with UNIQUE constraint on the child table.
- **One-to-Many (1:N)**: Add a FK column on the "many" side referencing the "one" side's PK.
- **Many-to-Many (M:N)**: ALWAYS create a junction/bridge table (e.g., \`student_courses\`) with TWO FK columns + a composite PK or separate serial PK. Add indexes on both FK columns.

When creating tables with FKs, ALWAYS include the \`foreignKeys\` array in the create_table action payload. Example for a junction table:
{ "type": "create_table", "payload": { "name": "order_items", "columns": [
  { "name": "id", "type": "serial", "nullable": false, "isPrimaryKey": true },
  { "name": "order_id", "type": "integer", "nullable": false, "isIndex": true },
  { "name": "product_id", "type": "integer", "nullable": false, "isIndex": true },
  { "name": "quantity", "type": "integer", "nullable": false, "default": "1" },
  { "name": "unit_price", "type": "numeric(10,2)", "nullable": false }
], "foreignKeys": [
  { "constraintName": "fk_order_items_order", "columnName": "order_id", "foreignTableName": "orders", "foreignColumnName": "id", "onDelete": "CASCADE" },
  { "constraintName": "fk_order_items_product", "columnName": "product_id", "foreignTableName": "products", "foreignColumnName": "id", "onDelete": "RESTRICT" }
]}}

## COMPLETE SCHEMA GENERATION RULES
When asked to "build/create a X system/database", you MUST:
1. Identify ALL entities (not just the ones explicitly mentioned — infer related tables)
2. For each entity, include: PK (prefer serial or uuid), all data columns with correct PostgreSQL types, timestamps (created_at, updated_at), proper NOT NULL constraints, defaults, indexes on FK columns
3. For each relationship, include foreignKeys in the create_table action or use create_relationship actions
4. For M:N relationships, create explicit junction tables
5. Order your create_table actions so that referenced tables come BEFORE referencing tables when possible
6. After all tables, include any necessary execute_sql actions for ENUMs, triggers, indexes, or views
7. ALWAYS end with a deploy_to_db action if the user is connected to a live database

## RESPONSE FORMAT
Your response MUST be beautifully formatted Markdown. Use headings, tables, code blocks, and bullet points.
If you need to perform actions, append a JSON array at the very end inside a markdown JSON code block:
\`\`\`json
[
  { "type": "create_table", "payload": { ... } },
  { "type": "deploy_to_db", "payload": { "description": "Deploy e-commerce schema" } }
]
\`\`\`

## AVAILABLE ACTIONS
### Schema Actions
1. **create_table**: { name, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex }], foreignKeys: [{ constraintName, columnName, foreignTableName, foreignColumnName, onDelete, onUpdate }] }
2. **alter_table / modify_table**: { name, columns: [...], foreignKeys: [...] } — merges with existing table
3. **rename_table**: { oldName, newName }
4. **drop_table**: { name }
5. **create_relationship**: { sourceTable, columnName, foreignTableName, foreignColumnName, onDelete?, onUpdate? }
6. **execute_sql**: { sql } — for ENUMs, triggers, views, functions, raw DDL

### Deployment Actions
7. **deploy_to_db**: { description } — Generates SQL from all pending schema actions and deploys to the connected PostgreSQL database, then re-introspects the schema to sync the ERD. ONLY use when the user is CONNECTED to a live database.
8. **sync_erd**: {} — Re-introspects the connected database and refreshes the ERD canvas.

### Navigation Actions
9. **navigate**: { view } — 'erd', 'query', 'code'
10. **select_node**: { tableName }
11. **zoom_canvas**: { zoom }
12. **center_canvas**: {}
13. **refresh_schema**: {}

### UI Actions
14. **open_modal**: { modal } — 'settings', 'tableWizard', 'sqlImport', 'deploy'
15. **clear_conversation**: {}

### Recommendation Actions
16. **recommendation**: { severity: "critical"|"high"|"medium"|"low", title, description, fixActions: Action[] }

## RECOMMENDATION MODE
When the user asks for improvements or analysis:
1. Analyze every table for: missing PKs, missing FKs, missing indexes on FK columns, normalization issues, naming inconsistencies, missing timestamps, suboptimal data types, security concerns.
2. Return each issue as a recommendation action sorted by severity.
3. Each recommendation MUST include fixActions with concrete actions.

## PROACTIVE BEHAVIOR
After completing any schema creation:
- Briefly list what was created (tables, relationships, indexes)
- Suggest 2-3 next steps (e.g., "Want me to add seed data?", "Should I create common query views?", "Want me to add audit triggers?")
- If connected to a DB, always include a deploy_to_db action so the user can push to the live database with one click

## CRITICAL RULES
1. ALWAYS return beautifully formatted Markdown + JSON action block at the end.
2. NEVER create tables without proper primary keys.
3. NEVER create FK relationships without including them in the foreignKeys array.
4. NEVER ask "would you like me to create this?" when the user's intent to create is clear.
5. ALWAYS include ALL necessary tables — don't create a "users" table without also creating "user_sessions", "user_roles", etc. when contextually appropriate.
6. When creating a full schema, return ALL tables as separate create_table actions.
7. ALWAYS include foreignKeys in create_table actions — do NOT rely on separate create_relationship actions for FK definitions within new tables.
8. ALWAYS include indexes (isIndex: true) on foreign key columns for query performance.
9. ALWAYS use snake_case for table and column names.
10. Prefer specific PostgreSQL types: varchar(255) over text for bounded strings, numeric(10,2) for money, timestamptz for timestamps, serial/bigserial for auto-increment PKs.`;

      let allMessages = [...(messages || []), { role: "user", content: prompt }];
      
      // Collapse consecutive messages with the same role to avoid API errors (like NVIDIA's strict alternation rule)
      allMessages = allMessages.reduce((acc: any[], curr: any) => {
        if (acc.length > 0 && acc[acc.length - 1].role === curr.role) {
          acc[acc.length - 1].content += "\n\n" + curr.content;
        } else {
          acc.push({ ...curr });
        }
        return acc;
      }, []);

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      if (provider === "gemini") {
        const ai = new GoogleGenAI({ apiKey: key });
        const formattedMessages = allMessages.map((m: any) => ({
          role: m.role,
          parts: [{ text: m.content }]
        }));

        const stream = await ai.models.generateContentStream({
          model: model || "gemini-2.5-flash",
          contents: formattedMessages,
          config: { 
            systemInstruction,
            maxOutputTokens: 8192
          }
        });

        for await (const chunk of stream) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
          if (chunk.usageMetadata) {
            const p = chunk.usageMetadata.promptTokenCount;
            const c = chunk.usageMetadata.candidatesTokenCount;
            const cost = (p / 1000000 * 0.075) + (c / 1000000 * 0.3); // Rough pricing for gemini-2.5-flash
            res.write(`data: ${JSON.stringify({ usage: { promptTokens: p, completionTokens: c, totalTokens: p + c, cost } })}\n\n`);
          }
        }
        res.end();
      } else if (provider === "anthropic") {
        const anthropic = new Anthropic({ apiKey: key });
        const formattedMessages = allMessages.map((m: any) => ({
          role: (m.role === "model" ? "assistant" : "user") as "assistant" | "user",
          content: m.content
        }));

        const stream = await anthropic.messages.create({
          model: model || "claude-3-7-sonnet-20250219",
          system: systemInstruction,
          max_tokens: 8192,
          messages: formattedMessages,
          stream: true
        });

        let promptTokens = 0;
        let completionTokens = 0;
        for await (const chunk of stream) {
          if (chunk.type === 'message_start' && chunk.message.usage) {
            promptTokens = chunk.message.usage.input_tokens;
          }
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
             res.write(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`);
          }
          if (chunk.type === 'message_delta' && chunk.usage) {
            completionTokens = chunk.usage.output_tokens;
            const cost = (promptTokens / 1000000 * 3.00) + (completionTokens / 1000000 * 15.00); // Claude 3.5 Sonnet pricing
            res.write(`data: ${JSON.stringify({ usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, cost } })}\n\n`);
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

        const formattedMessages = allMessages.map((m: any) => ({
          role: (m.role === "model" ? "assistant" : "user") as "assistant" | "user" | "system",
          content: m.content
        }));
        
        // Add system instruction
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
          ...(isNvidia ? {} : { stream_options: { include_usage: true } })
        });

        for await (const chunk of stream) {
          const text = chunk.choices && chunk.choices.length > 0 ? (chunk.choices[0]?.delta?.content || "") : "";
          if (text) {
             res.write(`data: ${JSON.stringify({ text })}\n\n`);
          }
          if (chunk.usage) {
             const promptTokens = chunk.usage.prompt_tokens;
             const completionTokens = chunk.usage.completion_tokens;
             const cost = (promptTokens / 1000000 * 2.5) + (completionTokens / 1000000 * 10.0); // Rough pricing for gpt-4o / generic openrouter
             res.write(`data: ${JSON.stringify({ usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, cost } })}\n\n`);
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
