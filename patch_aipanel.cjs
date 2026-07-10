const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

content = content.replace(/case "open_modal":[\s\S]*?break;/g, 'case "open_modal":\n        if (action.payload.modal === "settings") setSettingsOpen(true);\n        if (action.payload.modal === "tableWizard") setTableWizardOpen(true);\n        if (action.payload.modal === "sqlImport") setSqlImportOpen(true);\n        if (action.payload.modal === "deploy") setDeployModalOpen(true);\n        break;\n      case "execute_sql":\n        useAppStore.getState().setQuerySql(action.payload.sql);\n        useAppStore.getState().setViewMode("query");\n        break;');

fs.writeFileSync('src/components/AIPanel.tsx', content);
