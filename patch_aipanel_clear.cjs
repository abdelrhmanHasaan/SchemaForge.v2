const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldDrawer = `      case "close_drawer":
        if (state.isAIPanelOpen) state.toggleAIPanel();
        break;`;

const newDrawer = `      case "close_drawer":
        if (state.isAIPanelOpen) state.toggleAIPanel();
        break;
      case "clear_conversation":
      case "clearConversation":
        useAIAgentStore.getState().clearMessages();
        toast.success("Conversation cleared");
        break;`;

content = content.replace(oldDrawer, newDrawer);
fs.writeFileSync('src/components/AIPanel.tsx', content);
