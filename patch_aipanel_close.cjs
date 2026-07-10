const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldDrawer = `      case "openDrawer":
      case "open_drawer":
        if (!state.isAIPanelOpen) state.toggleAIPanel();
        break;`;

const newDrawer = `      case "openDrawer":
      case "open_drawer":
        if (!state.isAIPanelOpen) state.toggleAIPanel();
        break;
      case "closeDrawer":
      case "close_drawer":
        if (state.isAIPanelOpen) state.toggleAIPanel();
        break;`;

content = content.replace(oldDrawer, newDrawer);
fs.writeFileSync('src/components/AIPanel.tsx', content);
