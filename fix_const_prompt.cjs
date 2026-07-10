const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  'const { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model } = req.body;',
  'let { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model } = req.body;'
);

fs.writeFileSync('server.ts', content);
