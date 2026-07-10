const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldActions = `16. close_drawer: {}`;

const newActions = `16. close_drawer: {}
17. clear_conversation: {}`;

content = content.replace(oldActions, newActions);
fs.writeFileSync('server.ts', content);
