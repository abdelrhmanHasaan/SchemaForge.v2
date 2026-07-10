const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const startIdx = content.indexOf('app.post("/api/ai/chat"');
const endIdx = content.indexOf('// Vite middleware for development');

const part1 = content.substring(0, startIdx);
const part3 = content.substring(endIdx);

const newChat = `app.post("/api/ai/chat", async (req, res) => {
    try {
      const { prompt, tables, apiKey, provider = "gemini", baseUrl, messages } = req.body;
      
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return res.status(400).json({ success: false, error: "Missing API Key" });
      }

      const systemInstruction = \`You are SQLTRONE, an expert AI Assistant for SchemaForge, a PostgreSQL Database Modeling application.
You have the ability to manage the database schema and control the UI.

Current schema context:
\${JSON.stringify(tables, null, 2)}

You MUST return your response as a highly polished, beautifully formatted Markdown string responding to the user. Use headings, code blocks, bullet points, and clean spacing. Write exactly as ChatGPT would.
If you need to perform actions, append a JSON array at the very end of your response inside a markdown JSON code block. Example:\n\` + \`\\n\\\\\`\\\\\`\\\\\`json\\n[\\n  { "type": "create_table", "payload": { ... } }\\n]\\n\\\\\`\\\\\`\\\\\`\\n\` + \`
Available Actions:
1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex }] }
2. modify_table: { name: string, columns: [...] }
3. delete_table: { name: string }
4. execute_sql: { sql: string }
5. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'
6. change_view_mode: { mode: string } // 'erd', 'query', 'code'
7. write_file: { path: string, content: string }

CAPABILITY NOTICE - FULL POSTGRESQL SUPPORT:
You are equipped to handle the COMPLETE PostgreSQL feature set. 
- You MUST support and generate any PostgreSQL data type (e.g., UUID, JSONB, tsvector, ENUM, composite types, arrays, ranges).
- You MUST support all Constraints, Indexes (GIN, GiST, BRIN), Triggers, Functions (PL/pgSQL), Views, and Cascade rules.
- You can explain execution plans by generating "EXPLAIN ANALYZE ..." queries and using 'execute_sql'.

CRITICAL RULES:
1. Your response MUST be human-readable Markdown.
2. ONLY include a JSON block at the very end if you are executing actions.
3. If the user mentions tables, schemas, databases, PostgreSQL, or standard SQL keywords, automatically switch into SQL Assistant mode and provide SQL-aware responses with SQL code blocks.
4. DO NOT invent parser errors.\`;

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
          model: "gemini-2.5-flash",
          contents: formattedMessages,
          config: { 
            systemInstruction
          }
        });

        for await (const chunk of stream) {
          res.write(\`data: \${JSON.stringify({ text: chunk.text })}\\n\\n\`);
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
          model: "claude-3-7-sonnet-20250219",
          system: systemInstruction,
          max_tokens: 4096,
          messages: formattedMessages,
          stream: true
        });

        for await (const chunk of stream) {
          if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
             res.write(\`data: \${JSON.stringify({ text: chunk.delta.text })}\\n\\n\`);
          }
        }
        res.end();
      } else {
        res.write(\`data: \${JSON.stringify({ error: "Unsupported provider for streaming" })}\\n\\n\`);
        res.end();
      }
    } catch (e: any) {
      console.error(e);
      res.write(\`data: \${JSON.stringify({ error: e.message })}\\n\\n\`);
      res.end();
    }
  });

  `;

content = part1 + newChat + part3;

fs.writeFileSync('server.ts', content);
