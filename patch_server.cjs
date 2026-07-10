const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

content = content.replace(
  'let { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model } = req.body;',
  'let { prompt, tables, apiKey, provider = "gemini", baseUrl, messages, model, appState } = req.body;'
);

const oldPrompt = `## Global Application Awareness
Current database schema context:
\${JSON.stringify(tables, null, 2)}`;

const newPrompt = `## Global Application Awareness
Current database schema context:
\${JSON.stringify(tables, null, 2)}
Current application state context:
\${JSON.stringify(appState || {}, null, 2)}
`;

content = content.replace(oldPrompt, newPrompt);
fs.writeFileSync('server.ts', content);
