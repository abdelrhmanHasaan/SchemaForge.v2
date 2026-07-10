const fs = require('fs');
let content = fs.readFileSync('src/store/aiAgentStore.ts', 'utf8');

content = content.replace('  addMessage: (message: Omit<Message, "id" | "timestamp">) => void;\n  clearMessages: () => void;', '  addMessage: (message: Omit<Message, "id" | "timestamp">) => string;\n  updateMessage: (id: string, updates: Partial<Message>) => void;\n  clearMessages: () => void;');

const addMessageImpl = `  addMessage: (message) => {
    const id = Math.random().toString(36).substring(7);
    set((state) => ({
      messages: [...state.messages, { ...message, id, timestamp: Date.now() }]
    }));
    return id;
  },
  updateMessage: (id, updates) => set((state) => ({
    messages: state.messages.map(m => m.id === id ? { ...m, ...updates } : m)
  })),`;

content = content.replace(/addMessage: \(message\) => set\(\(state\) => \(\{\s*messages: \[\.\.\.state\.messages, \{ \.\.\.message, id: [^\}]+\} \]\s*\}\)\),/, addMessageImpl);

fs.writeFileSync('src/store/aiAgentStore.ts', content);
