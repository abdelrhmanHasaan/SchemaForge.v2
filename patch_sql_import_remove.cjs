const fs = require('fs');
let content = fs.readFileSync('src/components/SqlImportModal.tsx', 'utf8');

content = content.replace('import { parse, Statement } from "pgsql-ast-parser";\n', '');

fs.writeFileSync('src/components/SqlImportModal.tsx', content);
