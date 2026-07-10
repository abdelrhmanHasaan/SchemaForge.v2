const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

content = content.replace(
  'const [isLoading, setIsLoading] = useState(false);\n  const [isTyping, setIsTyping] = useState(false);',
  'const [aiStatus, setAiStatus] = useState<"idle" | "thinking" | "generating" | "complete">("idle");'
);

content = content.replace(/setIsLoading\(true\);/g, 'setAiStatus("thinking");');
content = content.replace(/setIsTyping\(true\);/g, 'setAiStatus("generating");');
content = content.replace(/setIsLoading\(false\);/g, 'if (aiStatus !== "idle") { setAiStatus("idle"); }');
content = content.replace(/setIsTyping\(false\);/g, '');
content = content.replace(/isLoading/g, '(aiStatus !== "idle")');

const oldStatusIndicator = `{aiStatus !== "idle" && (
            <div className="flex items-start">
              <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-lg p-3 flex items-center space-x-2">
                <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />
                <span className="text-sm text-[var(--text-muted)]">{isTyping ? "SQLTRONE is typing..." : "SQLTRONE is thinking..."}</span>
              </div>
            </div>
          )}`;

const newStatusIndicator = `{aiStatus !== "idle" && (
            <div className="flex items-start">
              <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-lg py-2 px-4 flex items-center space-x-3 shadow-sm">
                {aiStatus === "thinking" && <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />}
                {aiStatus === "generating" && <Bot className="w-4 h-4 text-[var(--accent-blue)] animate-pulse" />}
                {aiStatus === "complete" && <Sparkles className="w-4 h-4 text-[var(--accent-green)]" />}
                
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {aiStatus === "thinking" && "Analyzing request..."}
                  {aiStatus === "generating" && "Generating response..."}
                  {aiStatus === "complete" && "Task complete"}
                </span>
                
                <div className="flex space-x-1 pl-2 ml-2 border-l border-[var(--surface-border)]">
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "thinking" ? "bg-[var(--accent-purple)] animate-ping" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "generating" ? "bg-[var(--accent-blue)] animate-ping" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "complete" ? "bg-[var(--accent-green)]" : "bg-[var(--surface-border)]"}\`} />
                </div>
              </div>
            </div>
          )}`;

content = content.replace(/{isTyping \? "SQLTRONE is typing\.\.\." : "SQLTRONE is thinking\.\.\."}/, 'REPLACEME');
// The exact string was replaced by regex for isLoading -> aiStatus. We'll do it by matching the block.

fs.writeFileSync('src/components/AIPanel.tsx', content);
