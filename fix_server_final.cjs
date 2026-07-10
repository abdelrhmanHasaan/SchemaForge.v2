const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

// The file currently has literal \`\`\`json which breaks the template string.
// We need to replace ```json with \\"```json\\" but since the file is currently broken with unescaped backticks...

// Let's just find the exact text and replace it with safe concatenation
const regex = /If you need to perform actions, append a JSON block at the very end of your response inside a markdown JSON code block\. Example:\n```json\n\[\n  \{ "type": "create_table", "payload": \{ \.\.\. \} \}\n\]\n```/g;

content = content.replace(regex, "If you need to perform actions, append a JSON array at the very end of your response inside a markdown JSON code block. Example:\\n\" + \"\\`\\`\\`json\\n[\\n  { \\\"type\\\": \\\"create_table\\\", \\\"payload\\\": { ... } }\\n]\\n\\`\\`\\`\" + \"\\n");

fs.writeFileSync('server.ts', content);
