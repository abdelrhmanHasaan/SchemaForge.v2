const fs = require('fs');
let content = fs.readFileSync('src/store/appStore.ts', 'utf8');

content = content.replace('  querySql: string;\n  querySql: string;\n', '  querySql: string;\n');
content = content.replace('  querySql: "SELECT version();",\n  querySql: "SELECT version();",\n', '  querySql: "SELECT version();",\n');

fs.writeFileSync('src/store/appStore.ts', content);
