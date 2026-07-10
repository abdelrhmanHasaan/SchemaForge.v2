const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

// Add updateMessage to destructured useAIAgentStore
content = content.replace(
  'addMessage, \n    clearMessages,',
  'addMessage, \n    updateMessage, \n    clearMessages,'
);
// just in case it's on the same line or formatted differently
content = content.replace(
  '    addMessage, \n    clearMessages,',
  '    addMessage, \n    updateMessage, \n    clearMessages,'
);

// Add Search, Save, Copy to lucide-react import
content = content.replace(
  'import { X, Bot, Sparkles, Send, User, CheckCircle2, Paperclip, FileText, Loader2, Play } from "lucide-react";',
  'import { X, Bot, Sparkles, Send, User, CheckCircle2, Paperclip, FileText, Loader2, Play, Search, Save, Copy } from "lucide-react";'
);

// Add toast import if missing
if (!content.includes('import { toast }')) {
  content = content.replace(
    'import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";',
    'import { toast } from "sonner";\nimport { Prism as SyntaxHighlighter } from "react-syntax-highlighter";'
  );
}

fs.writeFileSync('src/components/AIPanel.tsx', content);
