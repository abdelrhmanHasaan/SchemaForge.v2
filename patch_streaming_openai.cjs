const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const elseBlockOld = `      } else {
        res.write(\`data: \${JSON.stringify({ error: "Unsupported provider for streaming" })}\\n\\n\`);
        res.end();
      }`;

const elseBlockNew = `      } else {
        let defaultBaseUrl = undefined;
        if (provider === "openrouter") defaultBaseUrl = "https://openrouter.ai/api/v1";
        if (provider === "nvidia") defaultBaseUrl = "https://integrate.api.nvidia.com/v1";
        
        const openai = new OpenAI({
          apiKey: key,
          baseURL: baseUrl || defaultBaseUrl,
        });

        let model = "gpt-4o";
        if (provider === "openrouter") model = "anthropic/claude-3.5-sonnet";
        if (provider === "nvidia") model = "meta/llama-3.3-70b-instruct";
        // Also allow passing a model directly in the body in the future if needed

        const formattedMessages = messages.map((m) => ({
          role: m.role === "model" ? "assistant" : "user",
          content: m.content
        }));
        
        // Add system instruction as first message
        formattedMessages.unshift({ role: "system", content: systemInstruction });
        formattedMessages.push({ role: "user", content: prompt });

        const stream = await openai.chat.completions.create({
          model,
          messages: formattedMessages,
          stream: true
        });

        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content || "";
          if (text) {
             res.write(\`data: \${JSON.stringify({ text })}\\n\\n\`);
          }
        }
        res.end();
      }`;

content = content.replace(elseBlockOld, elseBlockNew);
fs.writeFileSync('server.ts', content);
