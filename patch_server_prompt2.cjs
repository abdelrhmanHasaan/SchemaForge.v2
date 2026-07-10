const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const additionalRules = `
CRITICAL RULES:
1. The "text" field MUST be human-readable Markdown. Never expose the JSON structure to the user.
2. ALWAYS output valid JSON.
3. If the user mentions tables, schemas, databases, PostgreSQL, or standard SQL keywords (CREATE TABLE, SELECT, JOIN, TRIGGER, etc.), you MUST automatically switch into SQL Assistant mode and provide SQL-aware responses. Provide SQL code blocks (\`\`\`sql ... \`\`\`) in your text responses automatically for the user to use.
4. DO NOT invent parser errors. The user has direct access to PostgreSQL, so if you output valid PostgreSQL SQL, it will execute correctly.

`;

content = content.replace(/CRITICAL RULES:[\s\S]*?2\. ALWAYS output valid JSON\./m, additionalRules.trim());

fs.writeFileSync('server.ts', content);
