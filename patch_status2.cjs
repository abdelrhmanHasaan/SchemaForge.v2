const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const regex = /\{\(aiStatus !== "idle"\) && \([\s\S]*?\}\n\s*\}\)/m;

const newStatusIndicator = `{aiStatus !== "idle" && (
            <div className="flex items-start mb-4">
              <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-full py-2 px-4 flex items-center space-x-3 shadow-sm max-w-fit">
                {aiStatus === "thinking" && <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />}
                {aiStatus === "generating" && <Bot className="w-4 h-4 text-[var(--accent-blue)] animate-pulse" />}
                {aiStatus === "complete" && <Sparkles className="w-4 h-4 text-[var(--accent-green)]" />}
                
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {aiStatus === "thinking" && "Thinking..."}
                  {aiStatus === "generating" && "Generating response..."}
                  {aiStatus === "complete" && "Task complete"}
                </span>
                
                <div className="flex space-x-1.5 pl-2 ml-2 border-l border-[var(--surface-border)]">
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "thinking" ? "bg-[var(--accent-purple)] animate-pulse" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "generating" ? "bg-[var(--accent-blue)] animate-pulse" : "bg-[var(--surface-border)]"}\`} />
                  <div className={\`w-1.5 h-1.5 rounded-full \${aiStatus === "complete" ? "bg-[var(--accent-green)]" : "bg-[var(--surface-border)]"}\`} />
                </div>
              </div>
            </div>
          )}`;

content = content.replace(regex, newStatusIndicator);

fs.writeFileSync('src/components/AIPanel.tsx', content);
