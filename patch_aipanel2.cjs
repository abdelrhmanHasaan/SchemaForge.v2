const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const newCodeRenderer = `
                      code(props) {
                        const {children, className, node, ref, ...rest} = props as any;
                        const match = /language-(\w+)/.exec(className || '');
                        const isSql = match && (match[1] === 'sql' || match[1] === 'postgresql' || match[1] === 'pgsql');
                        const codeString = String(children).replace(/\n$/, '');
                        
                        return match ? (
                          <div className="relative group my-3 rounded-md overflow-hidden border border-[var(--surface-border)]">
                            <div className="flex justify-between items-center bg-[var(--bg-elevated)] px-3 py-1 border-b border-[var(--surface-border)]">
                              <span className="text-xs font-mono text-[var(--text-muted)]">{isSql ? 'postgresql' : match[1]}</span>
                              <div className="flex items-center space-x-3">
                                {isSql && (
                                  <>
                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().setQuerySql(codeString);
                                        useAppStore.getState().setViewMode("query");
                                      }}
                                      className="text-xs text-[var(--accent-green)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Play className="w-3 h-3" />
                                      <span>Execute SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().setQuerySql(\`EXPLAIN ANALYZE \${codeString}\`);
                                        useAppStore.getState().setViewMode("query");
                                      }}
                                      className="text-xs text-[var(--accent-blue)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Search className="w-3 h-3" />
                                      <span>Explain SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        toast.success("Saved as migration (mock)");
                                      }}
                                      className="text-xs text-[var(--accent-purple)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Save className="w-3 h-3" />
                                      <span>Save as Migration</span>
                                    </button>
                                  </>
                                )}
                                <button 
                                  onClick={() => navigator.clipboard.writeText(codeString)}
                                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center space-x-1"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </button>
                              </div>
                            </div>
                            <SyntaxHighlighter
                              {...rest}
                              PreTag="div"
                              children={codeString}
                              language={isSql ? 'pgsql' : match[1]}
                              style={atomDark}
                              customStyle={{ margin: 0, padding: '1rem', background: 'var(--bg-primary)' }}
                            />
                          </div>
                        ) : (
                          <code {...rest} className="bg-[var(--bg-elevated)] text-[var(--accent-purple)] px-1.5 py-0.5 rounded text-xs font-mono">
                            {children}
                          </code>
                        );
                      }
`;

content = content.replace(/code\(props\) \{[\s\S]*?\}\n\s*\}\}\n/m, newCodeRenderer + '                    }}\n');

// We also need to import Save, Search, Copy
content = content.replace('import { Play, Sparkles, Loader2, FileText, X, Paperclip, Send } from "lucide-react";', 'import { Play, Sparkles, Loader2, FileText, X, Paperclip, Send, Save, Search, Copy } from "lucide-react";');

fs.writeFileSync('src/components/AIPanel.tsx', content);
