const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  'const { prompt, tables, apiKey, provider = "gemini", baseUrl, messages } = req.body;',
  'const { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model } = req.body;'
);

const anthropicModelOld = 'model: "claude-3-7-sonnet-20250219",';
const anthropicModelNew = 'model: model || "claude-3-7-sonnet-20250219",';

content = content.replace(anthropicModelOld, anthropicModelNew);

const geminiModelOld = 'model: "gemini-2.5-flash",';
const geminiModelNew = 'model: model || "gemini-2.5-flash",';

content = content.replace(geminiModelOld, geminiModelNew);

const openaiModelOld = `        let model = "gpt-4o";
        if (provider === "openrouter") model = "anthropic/claude-3.5-sonnet";
        if (provider === "nvidia") model = "meta/llama-3.3-70b-instruct";`;

const openaiModelNew = `        let useModel = model;
        if (!useModel) {
          useModel = "gpt-4o";
          if (provider === "openrouter") useModel = "anthropic/claude-3.5-sonnet";
          if (provider === "nvidia") useModel = "meta/llama-3.3-70b-instruct";
        }`;

content = content.replace(openaiModelOld, openaiModelNew);
content = content.replace(/model,\n          messages: formattedMessages,/g, 'model: useModel,\n          messages: formattedMessages,');

fs.writeFileSync('server.ts', content);
