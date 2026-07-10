const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

// The template literal starts with: const systemInstruction = `You are SQLTRONE
// Inside it, there are unescaped backticks that break the template literal.
// Let's replace ```json with \`\`\`json and ``` with \`\`\` inside that block.

content = content.replace("```json\\n[", "\\\\`\\\\`\\\\`json\\n[");
content = content.replace("]\\n```\\n", "]\\n\\\\`\\\\`\\\\`\\n");

fs.writeFileSync('server.ts', content);
