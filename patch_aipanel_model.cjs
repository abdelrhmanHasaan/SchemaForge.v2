const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

content = content.replace(
  'selectedProvider, \n    messages,',
  'selectedProvider, \n    selectedModel, \n    messages,'
);
// wait, the format is:
//   const { 
//     currentProvider, 
//     selectedProvider, 
//     messages, 
//     addMessage,
content = content.replace(
  '    selectedProvider, \n    messages, ',
  '    selectedProvider, \n    selectedModel, \n    messages, '
);

content = content.replace(
  'provider: currentProvider.id,\n          baseUrl: currentProvider.baseUrl,\n          messages: history',
  'provider: currentProvider.id,\n          model: selectedModel,\n          baseUrl: currentProvider.baseUrl,\n          messages: history'
);

fs.writeFileSync('src/components/AIPanel.tsx', content);
