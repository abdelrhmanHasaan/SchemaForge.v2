const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  'const { apiKey, provider = "gemini", baseUrl } = req.body;',
  'const { apiKey, provider = "gemini", baseUrl, model } = req.body;'
);

// We also need to fix `model,` to `model: useModel,` in /api/ai/test's openai block
const badOpenai = `        await openai.chat.completions.create({
          model,
          messages: [{ role: "user", content: "Hello" }],
          max_tokens: 5,
        });`;
const goodOpenai = `        await openai.chat.completions.create({
          model: useModel,
          messages: [{ role: "user", content: "Hello" }],
          max_tokens: 5,
        });`;

content = content.replace(badOpenai, goodOpenai);

fs.writeFileSync('server.ts', content);
