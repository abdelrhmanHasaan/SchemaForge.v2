const fs = require('fs');
let content = fs.readFileSync('src/components/QueryEditor.tsx', 'utf8');

content = content.replace(/const \[sql, setSql\] = useState\([\s\S]*?\);\n/, '');
content = content.replace('const { connectionConfig } = useAppStore();', 'const { connectionConfig, querySql: sql, setQuerySql: setSql } = useAppStore();');

fs.writeFileSync('src/components/QueryEditor.tsx', content);
