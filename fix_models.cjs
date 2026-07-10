const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

// Fix Anthropic in chat endpoint (only matches string exactly)
content = content.replace(
  /const stream = await anthropic\.messages\.create\(\{\n\s*model: "claude-3-7-sonnet-20250219",/g,
  'const stream = await anthropic.messages.create({\n          model: model || "claude-3-7-sonnet-20250219",'
);

// Fix Gemini in chat endpoint
content = content.replace(
  /const stream = await ai\.models\.generateContentStream\(\{\n\s*model: "gemini-2.5-flash",/g,
  'const stream = await ai.models.generateContentStream({\n          model: model || "gemini-2.5-flash",'
);

fs.writeFileSync('server.ts', content);
