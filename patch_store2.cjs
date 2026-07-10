const fs = require('fs');
let content = fs.readFileSync('src/store/appStore.ts', 'utf8');

content = content.replace('  isDeployModalOpen: boolean;\n', '  isDeployModalOpen: boolean;\n  querySql: string;\n');
content = content.replace('  setDeployModalOpen: (isOpen: boolean) => void;\n', '  setDeployModalOpen: (isOpen: boolean) => void;\n  setQuerySql: (sql: string) => void;\n');

content = content.replace('  isDeployModalOpen: false,\n', '  isDeployModalOpen: false,\n  querySql: "SELECT version();",\n');
content = content.replace('  setDeployModalOpen: (isOpen) => set({ isDeployModalOpen: isOpen }),\n', '  setDeployModalOpen: (isOpen) => set({ isDeployModalOpen: isOpen }),\n  setQuerySql: (sql) => set({ querySql: sql }),\n');

fs.writeFileSync('src/store/appStore.ts', content);
