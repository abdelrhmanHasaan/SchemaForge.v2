const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldAppState = `            isSqlImportOpen: useAppStore.getState().isSqlImportOpen,
            isConnected: useAppStore.getState().isConnected
          }`;

const newAppState = `            isSqlImportOpen: useAppStore.getState().isSqlImportOpen,
            isConnected: useAppStore.getState().isConnected,
            connectionConfig: useAppStore.getState().connectionConfig 
              ? { ...useAppStore.getState().connectionConfig, password: '[REDACTED]' } 
              : null
          }`;

content = content.replace(oldAppState, newAppState);
fs.writeFileSync('src/components/AIPanel.tsx', content);
