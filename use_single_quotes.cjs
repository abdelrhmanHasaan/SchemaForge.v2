const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const searchStr = "` + `\\n\\\\`\\\\`\\\\`json\\n[\\n  { \"type\": \"create_table\", \"payload\": { ... } }\\n]\\n\\\\`\\\\`\\\\`\\n` + `";
const replacement = "'\\n```json\\n[\\n  { \"type\": \"create_table\", \"payload\": { ... } }\\n]\\n```\\n' + `";

content = content.replace(searchStr, replacement);
fs.writeFileSync('server.ts', content);
