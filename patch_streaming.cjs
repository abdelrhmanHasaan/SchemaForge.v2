const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldSystemInstruction = `You MUST return a JSON object with two fields:
- "text": A highly polished, beautifully formatted Markdown string responding to the user. Use headings (e.g. # SQL Tables), code blocks, bullet points, and clean spacing. NEVER include JSON or internal action metadata in this text field. Write exactly as ChatGPT would.
- "actions": An array of action objects to execute.`;

const newSystemInstruction = `You MUST return your response as a highly polished, beautifully formatted Markdown string responding to the user. Use headings, code blocks, bullet points, and clean spacing. Write exactly as ChatGPT would.
If you need to perform actions, append a JSON block at the very end of your response inside a markdown JSON code block. Example:
\`\`\`json
[
  { "type": "create_table", "payload": { ... } }
]
\`\`\``;

content = content.replace(oldSystemInstruction, newSystemInstruction);

const oldCriticalRules = `CRITICAL RULES:
1. The "text" field MUST be human-readable Markdown. Never expose the JSON structure to the user.
2. ALWAYS output valid JSON.`;

const newCriticalRules = `CRITICAL RULES:
1. Your response MUST be human-readable Markdown.
2. ONLY include a JSON block at the very end if you are executing actions.`;

content = content.replace(oldCriticalRules, newCriticalRules);

content = content.replace('3. If no actions are needed, return an empty array for "actions".', '');

// Remove responseMimeType and responseSchema for gemini
content = content.replace(/responseMimeType: "application\/json",\s*responseSchema: \{[\s\S]*?\}\s*\}/, '}');

fs.writeFileSync('server.ts', content);
