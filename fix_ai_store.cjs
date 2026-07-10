const fs = require('fs');
let content = fs.readFileSync('src/store/aiAgentStore.ts', 'utf8');

const oldAddMessage = `  addMessage: (message) => set((state) => ({
    messages: [...state.messages, { ...message, id: Math.random().toString(36).substring(7), timestamp: Date.now() }]
  })),`;

const newAddMessage = `  addMessage: (message) => {
    const id = Math.random().toString(36).substring(7);
    set((state) => ({
      messages: [...state.messages, { ...message, id, timestamp: Date.now() }]
    }));
    return id;
  },
  updateMessage: (id, updates) => set((state) => ({
    messages: state.messages.map(m => m.id === id ? { ...m, ...updates } : m)
  })),`;

content = content.replace(oldAddMessage, newAddMessage);
fs.writeFileSync('src/store/aiAgentStore.ts', content);
