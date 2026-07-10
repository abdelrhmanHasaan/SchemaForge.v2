const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

content = content.replace('const [isLoading, setIsLoading] = useState(false);', 'const [isLoading, setIsLoading] = useState(false);\n  const [isTyping, setIsTyping] = useState(false);');

content = content.replace('const msgId = addMessage({ role: "assistant", content: "" });', 'const msgId = addMessage({ role: "assistant", content: "" });\n      setIsTyping(true);');

content = content.replace('} finally {\n      setIsLoading(false);', '} finally {\n      setIsLoading(false);\n      setIsTyping(false);');

content = content.replace('SQLTRONE is thinking...', '{isTyping ? "SQLTRONE is typing..." : "SQLTRONE is thinking..."}');

fs.writeFileSync('src/components/AIPanel.tsx', content);
