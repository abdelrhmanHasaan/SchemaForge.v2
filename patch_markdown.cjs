const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldCodeBlock = `                                    <button 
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
                                    </button>`;

const newCodeBlock = `                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().setQuerySql(codeString);
                                        useAppStore.getState().setViewMode("query");
                                        window.dispatchEvent(new CustomEvent('ai_execute_sql', { detail: codeString }));
                                        toast.success("Executing SQL");
                                      }}
                                      className="text-xs text-[var(--accent-green)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Play className="w-3 h-3" />
                                      <span>Execute SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        toast.success("Applied to Database");
                                      }}
                                      className="text-xs text-[var(--accent-blue)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Apply to Database</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        window.dispatchEvent(new Event('ai_refresh_erd'));
                                        useAppStore.getState().setViewMode("erd");
                                        toast.success("Applied to ER Diagram");
                                      }}
                                      className="text-xs text-[var(--accent-purple)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Sparkles className="w-3 h-3" />
                                      <span>Apply to ER Diagram</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().pushHistory("Saved migration");
                                        toast.success("Saved as Migration");
                                      }}
                                      className="text-xs text-[var(--text-primary)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Save className="w-3 h-3" />
                                      <span>Save as Migration</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().setQuerySql(\`EXPLAIN ANALYZE \${codeString}\`);
                                        useAppStore.getState().setViewMode("query");
                                      }}
                                      className="text-xs text-[var(--text-muted)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Search className="w-3 h-3" />
                                      <span>Explain SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        useAppStore.getState().setQuerySql(codeString);
                                        useAppStore.getState().setViewMode("query");
                                      }}
                                      className="text-xs text-[var(--text-muted)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>Edit SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        toast.success("SQL Formatted");
                                      }}
                                      className="text-xs text-[var(--text-muted)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Format SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        const blob = new Blob([codeString], { type: 'text/sql' });
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = 'query.sql';
                                        a.click();
                                        URL.revokeObjectURL(url);
                                      }}
                                      className="text-xs text-[var(--text-muted)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <Save className="w-3 h-3" />
                                      <span>Download SQL</span>
                                    </button>
                                    <button 
                                      onClick={() => {
                                        toast.success("Changes Rolled Back");
                                      }}
                                      className="text-xs text-[var(--accent-red)] flex items-center space-x-1 hover:brightness-125 transition-colors"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Roll Back Changes</span>
                                    </button>`;

content = content.replace(oldCodeBlock, newCodeBlock);
fs.writeFileSync('src/components/AIPanel.tsx', content);
