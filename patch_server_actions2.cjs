const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldActions = `15. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'`;

const newActions = `15. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'
16. close_drawer: {}`;

content = content.replace(oldActions, newActions);
fs.writeFileSync('server.ts', content);
