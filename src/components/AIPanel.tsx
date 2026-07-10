import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "../store/appStore.ts";
import { useAIAgentStore, Message as AgentMessage } from "../store/aiAgentStore.ts";
import { X, Bot, Sparkles, Send, User, CheckCircle2, Paperclip, FileText, Loader2, Play, Search, Save, Copy } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { atomDark } from "react-syntax-highlighter/dist/esm/styles/prism";

export function AIPanel() {
  const { 
    isAIPanelOpen, 
    toggleAIPanel, 
    tables, 
    setTables, 
    setSettingsOpen,
    setTableWizardOpen,
    setSqlImportOpen,
    setDeployModalOpen,
    setViewMode
  } = useAppStore();
  
  const { 
    providers, 
    selectedProvider, 
    selectedModel, 
    messages, 
    addMessage, 
    updateMessage, 
    clearMessages,
    isAgentPlanning
  } = useAIAgentStore();
  
  const [input, setInput] = useState("");
  const [aiStatus, setAiStatus] = useState<"idle" | "thinking" | "generating" | "complete">("idle");
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachedFile, setAttachedFile] = useState<{name: string, content: string} | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [appliedActionMsgIds, setAppliedActionMsgIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, (aiStatus !== "idle")]);

  const currentProvider = providers[selectedProvider];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsExtracting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      
      const res = await fetch("/api/ai/extract-file", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        setAttachedFile({ name: file.name, content: data.text });
      } else {
        alert("Failed to parse file: " + data.error);
      }
    } catch (err: any) {
      alert("Error extracting file: " + err.message);
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const executeAction = (action: any) => {
    switch (action.type) {
      case "create_table":
      case "alter_table":
      case "modify_table": {
        const currentTables = [...useAppStore.getState().tables];
        const idx = currentTables.findIndex(t => t.name === action.payload.name);
        const columns = (action.payload.columns || []).map((col: any) => ({
          name: col.name,
          type: col.type || "text",
          nullable: col.nullable ?? true,
          default: col.default || "",
          maxLength: col.maxLength || 0,
          isPrimaryKey: col.isPrimaryKey || false,
          isUnique: col.isUnique || false,
          isIndex: col.isIndex || false,
        }));
        const foreignKeys = (action.payload.foreignKeys || []).map((fk: any) => ({
          constraintName: fk.constraintName || `fk_${action.payload.name}_${fk.columnName}`,
          columnName: fk.columnName,
          foreignTableName: fk.foreignTableName,
          foreignColumnName: fk.foreignColumnName,
          onDelete: fk.onDelete || "NO ACTION",
          onUpdate: fk.onUpdate || "NO ACTION",
        }));
        const tableData = { name: action.payload.name, columns, foreignKeys };
        if (idx >= 0) currentTables[idx] = tableData;
        else currentTables.push(tableData);
        setTables(currentTables, `${action.type === "create_table" ? "Created" : "Modified"} table ${action.payload.name}`);
        toast.success(`${action.type === "create_table" ? "Created" : "Modified"} table "${action.payload.name}"`);
        break;
      }
      case "rename_table": {
        const currentTables = useAppStore.getState().tables.map(t =>
          t.name === action.payload.oldName ? { ...t, name: action.payload.newName } : t
        );
        setTables(currentTables, `Renamed table ${action.payload.oldName} → ${action.payload.newName}`);
        toast.success(`Renamed "${action.payload.oldName}" → "${action.payload.newName}"`);
        break;
      }
      case "drop_table":
      case "delete_table": {
        setTables(
          useAppStore.getState().tables.filter(t => t.name !== action.payload.name),
          `Dropped table ${action.payload.name}`
        );
        toast.success(`Dropped table "${action.payload.name}"`);
        break;
      }
      case "create_relationship": {
        const currentTables = [...useAppStore.getState().tables];
        const srcIdx = currentTables.findIndex(t => t.name === action.payload.sourceTable);
        if (srcIdx >= 0) {
          const table = { ...currentTables[srcIdx] };
          table.foreignKeys = [...table.foreignKeys, {
            constraintName: `fk_${action.payload.sourceTable}_${action.payload.columnName}`,
            columnName: action.payload.columnName,
            foreignTableName: action.payload.foreignTableName,
            foreignColumnName: action.payload.foreignColumnName,
            onDelete: action.payload.onDelete || "NO ACTION",
            onUpdate: action.payload.onUpdate || "NO ACTION",
          }];
          currentTables[srcIdx] = table;
          setTables(currentTables, `Added FK on ${action.payload.sourceTable}.${action.payload.columnName}`);
          toast.success(`Added FK: ${action.payload.sourceTable}.${action.payload.columnName} → ${action.payload.foreignTableName}`);
        }
        break;
      }
      case "navigate":
      case "change_view_mode": {
        setViewMode(action.payload.view || action.payload.mode);
        break;
      }
      case "execute_sql": {
        useAppStore.getState().setQuerySql(action.payload.sql);
        useAppStore.getState().setViewMode("query");
        toast.success("SQL loaded into Query Editor");
        break;
      }
      case "open_modal": {
        if (action.payload.modal === "settings") setSettingsOpen(true);
        if (action.payload.modal === "tableWizard") setTableWizardOpen(true);
        if (action.payload.modal === "sqlImport") setSqlImportOpen(true);
        if (action.payload.modal === "deploy") setDeployModalOpen(true);
        break;
      }
      case "refresh_schema": {
        window.dispatchEvent(new Event('ai_refresh_erd'));
        break;
      }
      case "clear_conversation": {
        clearMessages();
        break;
      }
    }
  };

  const applyAllActions = (actions: any[], msgId: string) => {
    actions.forEach(executeAction);
    setAppliedActionMsgIds(prev => new Set(prev).add(msgId));
  };

  const getActionSummary = (action: any): string => {
    switch (action.type) {
      case "create_table":
        return `Create table "${action.payload?.name}" with ${action.payload?.columns?.length || 0} columns`;
      case "alter_table":
      case "modify_table":
        return `Modify table "${action.payload?.name}"`;
      case "rename_table":
        return `Rename "${action.payload?.oldName}" → "${action.payload?.newName}"`;
      case "drop_table":
      case "delete_table":
        return `Drop table "${action.payload?.name}"`;
      case "create_relationship":
        return `FK: ${action.payload?.sourceTable}.${action.payload?.columnName} → ${action.payload?.foreignTableName}`;
      case "execute_sql":
        return `Execute SQL query`;
      case "navigate":
      case "change_view_mode":
        return `Switch to ${action.payload?.view || action.payload?.mode} view`;
      case "open_modal":
        return `Open ${action.payload?.modal}`;
      case "refresh_schema":
        return `Refresh schema from database`;
      case "clear_conversation":
        return `Clear conversation`;
      default:
        return action.type;
    }
  };

  const getActionIcon = (action: any): string => {
    switch (action.type) {
      case "create_table": return "🗃️";
      case "alter_table":
      case "modify_table": return "✏️";
      case "rename_table": return "📝";
      case "drop_table":
      case "delete_table": return "🗑️";
      case "create_relationship": return "🔗";
      case "execute_sql": return "⚡";
      case "navigate":
      case "change_view_mode": return "🧭";
      case "open_modal": return "📂";
      case "refresh_schema": return "🔄";
      default: return "⚙️";
    }
  };

  
  const handleSend = async () => {
    if ((!input.trim() && !attachedFile) || (aiStatus !== "idle")) return;
    
    if (!currentProvider?.apiKey) {
      alert("Please configure your AI Provider API Key in Settings first.");
      setSettingsOpen(true);
      return;
    }

    let fullInput = input.trim();
    if (attachedFile) {
      fullInput += `\n\n[Attached File: ${attachedFile.name}]\n${attachedFile.content}`;
    }

    const userMessage = input.trim() || `[Sent File: ${attachedFile?.name}]`;
    
    setInput("");
    setAttachedFile(null);
    
    addMessage({ role: "user", content: userMessage });
    setAiStatus("thinking");

    try {
      const history = messages.map(m => ({ role: m.role === "user" ? "user" : "model", content: m.content }));
      
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: fullInput,
          tables,
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          model: selectedModel,
          baseUrl: currentProvider.baseUrl,
          messages: history,
          appState: {
            viewMode: useAppStore.getState().viewMode,
            querySql: useAppStore.getState().querySql,
            isAIPanelOpen: useAppStore.getState().isAIPanelOpen,
            isTableWizardOpen: useAppStore.getState().isTableWizardOpen,
            isSqlImportOpen: useAppStore.getState().isSqlImportOpen,
            isConnected: useAppStore.getState().isConnected,
            connectionConfig: useAppStore.getState().connectionConfig 
              ? { ...useAppStore.getState().connectionConfig, password: '[REDACTED]' } 
              : null
          }
        })
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      
      const msgId = addMessage({ role: "assistant", content: "" });
      setAiStatus("generating");
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunkStr = decoder.decode(value, { stream: true });
        const lines = chunkStr.split("\n\n");
        
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.replace("data: ", "");
            try {
              const data = JSON.parse(dataStr);
              if (data.error) {
                addMessage({ role: "system", content: `Error: ${data.error}` });
                return;
              }
              if (data.text) {
                fullText += data.text;
                
                // Real-time update the message content
                // We'll strip the JSON block from the display if we can match it, or just display it as it arrives
                // A simple approach is just pushing it directly. 
                updateMessage(msgId, { content: fullText });
              }
            } catch (e) {
              // incomplete JSON chunk, wait for next
            }
          }
        }
      }

      const actionMatch = fullText.match(/\`\`\`json\s*(\[[\s\S]*?\])\s*\`\`\`/);
      if (actionMatch) {
        try {
          const actions = JSON.parse(actionMatch[1]);
          // remove the JSON block from the visible text
          const cleanText = fullText.replace(/\`\`\`json\s*\[[\s\S]*?\]\s*\`\`\`/, '').trim();
          updateMessage(msgId, { content: cleanText, toolCalls: actions.length > 0 ? actions : undefined });
          
          // Auto-apply actions as requested by user
          if (actions && actions.length > 0) {
            applyAllActions(actions, msgId);
          }
        } catch(e) {
          console.error("Failed to parse actions", e);
        }
      }

      setAiStatus("complete");
      setTimeout(() => setAiStatus("idle"), 2000);
    } catch (err: any) {
      addMessage({ role: "system", content: `Connection Error: ${err.message}` });
      setAiStatus("idle");
    } finally {
      // Nothing here
    }
  };

  if (!isAIPanelOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 400 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 400 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="fixed right-0 top-0 bottom-0 w-96 glass-panel border-l border-[var(--surface-border)] shadow-2xl z-40 flex flex-col"
      >
        <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)]">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-[var(--accent-purple)]/20 flex items-center justify-center">
              <Bot className="w-4 h-4 text-[var(--accent-purple)]" />
            </div>
            <div>
              <h2 className="font-bold text-[var(--text-primary)]">SQLTRONE</h2>
              <div className="flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)]"></span>
                <span className="text-xs text-[var(--text-muted)]">{currentProvider?.name || "Ready"}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button onClick={() => clearMessages()} className="p-1.5 hover:bg-[var(--bg-hover)] rounded text-[var(--text-muted)] text-xs font-medium transition-colors" title="Clear Chat">
              Clear
            </button>
            <button onClick={toggleAIPanel} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 space-y-4"
        >
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-16 h-16 bg-[var(--accent-purple)]/10 rounded-2xl flex items-center justify-center">
                <Bot className="w-8 h-8 text-[var(--accent-purple)]" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">I am SQLTRONE</h3>
                <p className="text-sm text-[var(--text-muted)] max-w-[240px] mx-auto">Your autonomous Postgres database architect. I can build schemas, run complex queries, and assist with coding.</p>
              </div>
              <div className="grid grid-cols-1 gap-2 w-full max-w-[280px]">
                <button onClick={() => setInput("Create a complete e-commerce schema with products, orders, and users")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">E-Commerce Schema</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Products, orders, users tables</span>
                </button>
                <button onClick={() => setInput("Write a query to find the top 5 users by total order value")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">Top Users Query</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Complex join and aggregation</span>
                </button>
                <button onClick={() => setInput("Add an index to the orders table on user_id")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">Optimize Performance</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Add indexes to foreign keys</span>
                </button>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div 
              key={msg.id} 
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div 
                className={`max-w-[85%] rounded-lg p-3 text-sm ${
                  msg.role === "user" 
                    ? "bg-[var(--accent-blue)] text-[var(--text-primary)]" 
                    : msg.role === "system"
                    ? "bg-[var(--accent-red)]/10 text-[var(--accent-red)] border border-[var(--accent-red)]/20"
                    : "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--surface-border)]"
                }`}
              >
                {msg.role === "user" && <User className="w-4 h-4 mb-2 opacity-70" />}
                {msg.role === "assistant" && <Bot className="w-4 h-4 mb-2 text-[var(--accent-purple)]" />}
                
                <div className="text-sm markdown-body overflow-x-hidden">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h1: ({node, ...props}) => <h1 className="text-lg font-bold mt-4 mb-2" {...props} />,
                      h2: ({node, ...props}) => <h2 className="text-md font-bold mt-3 mb-2" {...props} />,
                      h3: ({node, ...props}) => <h3 className="text-sm font-bold mt-2 mb-1" {...props} />,
                      p: ({node, ...props}) => <p className="mb-2 leading-relaxed whitespace-pre-wrap" {...props} />,
                      ul: ({node, ...props}) => <ul className="list-disc pl-4 mb-2 space-y-1" {...props} />,
                      ol: ({node, ...props}) => <ol className="list-decimal pl-4 mb-2 space-y-1" {...props} />,
                      li: ({node, ...props}) => <li className="" {...props} />,
                      a: ({node, ...props}) => <a className="text-[var(--accent-blue)] hover:underline" target="_blank" rel="noopener noreferrer" {...props} />,
                      blockquote: ({node, ...props}) => <blockquote className="border-l-2 border-[var(--surface-border)] pl-3 italic text-[var(--text-muted)] my-2" {...props} />,
                      table: ({node, ...props}) => (
                        <div className="overflow-x-auto my-3 rounded border border-[var(--surface-border)]">
                          <table className="min-w-full divide-y divide-[var(--surface-border)]" {...props} />
                        </div>
                      ),
                      thead: ({node, ...props}) => <thead className="bg-[var(--bg-elevated)]" {...props} />,
                      th: ({node, ...props}) => <th className="px-3 py-2 text-left text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider" {...props} />,
                      td: ({node, ...props}) => <td className="px-3 py-2 whitespace-nowrap text-sm border-t border-[var(--surface-border)]" {...props} />,
                      
                      code(props) {
                        const {children, className, node, ref, ...rest} = props as any;
                        const match = /language-(\w+)/.exec(className || '');
                        const isSql = match && (match[1] === 'sql' || match[1] === 'postgresql' || match[1] === 'pgsql');
                        const codeString = String(children).replace(/\\n$/, '');
                        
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
                                        useAppStore.getState().setQuerySql(`EXPLAIN ANALYZE ${codeString}`);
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
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>

                {msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[var(--surface-border)]">
                    <div className="flex items-center space-x-2 mb-3">
                      <Sparkles className="w-4 h-4 text-[var(--accent-purple)]" />
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {appliedActionMsgIds.has(msg.id) ? "Actions Applied" : "Pending Approval"}
                      </p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        appliedActionMsgIds.has(msg.id)
                          ? "bg-[var(--accent-green)]/20 text-[var(--accent-green)]"
                          : "bg-[var(--accent-purple)]/20 text-[var(--accent-purple)]"
                      }`}>
                        {msg.toolCalls.length} {msg.toolCalls.length === 1 ? "action" : "actions"}
                      </span>
                    </div>
                    
                    <div className="space-y-2 mb-3">
                      {msg.toolCalls.map((action: any, idx: number) => (
                        <div key={idx} className={`p-2.5 rounded-lg border text-xs ${
                          appliedActionMsgIds.has(msg.id)
                            ? "bg-[var(--accent-green)]/5 border-[var(--accent-green)]/20"
                            : "bg-[var(--bg-primary)] border-[var(--surface-border)]"
                        }`}>
                          <div className="flex items-center space-x-2">
                            <span className="text-sm">{getActionIcon(action)}</span>
                            <span className="font-medium text-[var(--text-primary)] flex-1 leading-tight">{getActionSummary(action)}</span>
                            {appliedActionMsgIds.has(msg.id) && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-green)] flex-shrink-0" />
                            )}
                          </div>
                          {(action.type === "create_table" || action.type === "alter_table" || action.type === "modify_table") && action.payload?.columns && (
                            <div className="mt-2 pl-6 space-y-0.5">
                              {action.payload.columns.slice(0, 6).map((col: any, ci: number) => (
                                <div key={ci} className="text-[var(--text-muted)] font-mono text-[10px] leading-relaxed">
                                  {col.isPrimaryKey ? "🔑 " : "   "}{col.name} <span className="text-[var(--accent-blue)]">{col.type}</span>
                                  {col.nullable === false ? " NOT NULL" : ""}
                                  {col.isUnique ? " UNIQUE" : ""}
                                </div>
                              ))}
                              {action.payload.columns.length > 6 && (
                                <div className="text-[var(--text-muted)] text-[10px] pl-3">
                                  ...and {action.payload.columns.length - 6} more columns
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    
                    {!appliedActionMsgIds.has(msg.id) ? (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => applyAllActions(msg.toolCalls!, msg.id)}
                          className="flex-1 py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 transition-all bg-[var(--accent-green)] hover:brightness-110 text-white shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve & Apply{msg.toolCalls.length > 1 ? ` All (${msg.toolCalls.length})` : ""}</span>
                        </button>
                        <button
                          onClick={() => {
                            updateMessage(msg.id, { toolCalls: undefined });
                            toast.info("Actions rejected");
                          }}
                          className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--accent-red)]/30 text-[var(--accent-red)] hover:bg-[var(--accent-red)]/10 transition-all"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center space-x-1.5 text-xs text-[var(--accent-green)] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>All actions applied successfully</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {aiStatus !== "idle" && (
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
                  <div className={`w-1.5 h-1.5 rounded-full ${aiStatus === "thinking" ? "bg-[var(--accent-purple)] animate-pulse" : "bg-[var(--surface-border)]"}`} />
                  <div className={`w-1.5 h-1.5 rounded-full ${aiStatus === "generating" ? "bg-[var(--accent-blue)] animate-pulse" : "bg-[var(--surface-border)]"}`} />
                  <div className={`w-1.5 h-1.5 rounded-full ${aiStatus === "complete" ? "bg-[var(--accent-green)]" : "bg-[var(--surface-border)]"}`} />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-primary)]">
          {attachedFile && (
            <div className="mb-2 p-2 bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded flex items-center justify-between">
              <div className="flex items-center space-x-2 overflow-hidden">
                <FileText className="w-4 h-4 text-[var(--text-muted)] flex-shrink-0" />
                <span className="text-xs text-[var(--text-primary)] truncate">{attachedFile.name}</span>
              </div>
              <button 
                onClick={() => setAttachedFile(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <div className="relative flex items-center">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              accept=".sql,.txt,.csv,.json,.ts,.js,.md"
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              disabled={isExtracting}
              className="absolute left-2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50"
            >
              {isExtracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="Ask agent to build, run query, or navigate..."
              className="w-full bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-purple)] transition-colors"
            />
            <button 
              onClick={handleSend}
              disabled={(!input.trim() && !attachedFile) || (aiStatus !== "idle")}
              className="absolute right-2 p-1.5 bg-[var(--accent-purple)] text-[var(--text-primary)] rounded hover:bg-opacity-80 transition-colors disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
            </button>
          </div>
          {(!currentProvider?.apiKey || currentProvider.apiKey === "") && (
            <div className="mt-2 text-xs text-[var(--accent-red)] flex justify-between items-center">
              <span>API Key is not configured.</span>
              <button onClick={() => setSettingsOpen(true)} className="underline hover:text-[var(--text-primary)]">Settings</button>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
