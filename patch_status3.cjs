const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const targetStr = `{(aiStatus !== "idle") && (
            <div className="flex items-start">
              <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-lg p-3 flex items-center space-x-2">
                <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />
                <span className="text-sm text-[var(--text-muted)]">REPLACEME</span>
              </div>
            </div>
          )}`;

const newStatusIndicator = `{aiStatus !== "idle" && (
            <div className="flex items-start mb-2">
              <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-full py-2 px-4 flex items-center space-x-3 shadow-sm max-w-fit">
                {aiStatus === "thinking" && <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />}
                {aiStatus === "generating" && <Bot className="w-4 h-4 text-[var(--accent-blue)] animate-pulse" />}
                {aiStatus === "complete" && <Sparkles className="w-4 h-4 text-[var(--accent-green)]" />}
                
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {aiStatus === "thinking" && "Thinking..."}
                  {aiStatus === "generating" && "Generating..."}
                  {aiStatus === "complete" && "Complete"}
                </span>
                
                <div className="flex space-x-1 pl-3 ml-1 border-l border-[var(--surface-border)]">
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "thinking" ? "bg-[var(--accent-purple)] animate-pulse" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "generating" ? "bg-[var(--accent-blue)] animate-pulse" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "complete" ? "bg-[var(--accent-green)]" : "bg-[var(--surface-border)]"}\`} />
                </div>
              </div>
            </div>
          )}`;

content = content.replace(targetStr, newStatusIndicator);

fs.writeFileSync('src/components/AIPanel.tsx', content);
