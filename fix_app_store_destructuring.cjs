const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

content = content.replace(
  'const { isConnected, viewMode, theme } = useAppStore();',
  'const { isConnected, viewMode, theme, connectionConfig, setTables } = useAppStore();'
);

fs.writeFileSync('src/App.tsx', content);
