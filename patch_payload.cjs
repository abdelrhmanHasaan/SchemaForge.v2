const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldPayload = `        body: JSON.stringify({
          prompt: fullInput,
          tables,
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          model: selectedModel,
          baseUrl: currentProvider.baseUrl,
          messages: history
        })`;

const newPayload = `        body: JSON.stringify({
          prompt: fullInput,
          tables,
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          model: selectedModel,
          baseUrl: currentProvider.baseUrl,
          messages: history,
          appState: {
            viewMode: useAppStore.getState().viewMode,
            querySql: useAppStore.getState().querySql,
            isAIPanelOpen: useAppStore.getState().isAIPanelOpen,
            isTableWizardOpen: useAppStore.getState().isTableWizardOpen,
            isSqlImportOpen: useAppStore.getState().isSqlImportOpen,
            isConnected: useAppStore.getState().isConnected
          }
        })`;

content = content.replace(oldPayload, newPayload);
fs.writeFileSync('src/components/AIPanel.tsx', content);
