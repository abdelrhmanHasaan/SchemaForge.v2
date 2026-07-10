import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore, SchemaHistoryItem } from "../store/appStore.ts";
import { X, History, RotateCcw, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import Editor from "@monaco-editor/react";
import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";

function generateSchemaSql(tables: any[]) {
  let sql = "";
  tables.forEach(table => {
    sql += `CREATE TABLE "${table.name}" (\n`;
    const colDefs = table.columns.map((col: any) => {
      let def = `  "${col.name}" ${col.type}`;
      if (!col.nullable) def += " NOT NULL";
      if (col.default) def += ` DEFAULT ${col.default}`;
      if (col.isPrimaryKey) def += " PRIMARY KEY";
      if (col.isUnique && !col.isPrimaryKey) def += " UNIQUE";
      return def;
    });
    sql += colDefs.join(",\n");
    sql += "\n);\n\n";
  });
  return sql;
}

export function HistorySidebar() {
  const { isHistorySidebarOpen, toggleHistorySidebar, history, revertToHistory, tables } = useAppStore();
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);
  const resolvedTheme = useResolvedTheme();

  const handleRevert = (id: string) => {
    if (confirm("Are you sure you want to revert to this version? Current unsaved changes will be lost.")) {
      revertToHistory(id);
      setSelectedVersion(null);
      toast("Reverted to previous version");
    }
  };

  const selectedItem = history.find(h => h.id === selectedVersion);
  const currentSql = generateSchemaSql(tables);
  const historySql = selectedItem ? generateSchemaSql(selectedItem.tables) : "";

  return (
    <AnimatePresence>
      {isHistorySidebarOpen && (
        <motion.div
          initial={{ x: "100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed right-0 top-0 bottom-0 w-96 glass-panel border-l border-[var(--surface-border)] shadow-2xl z-40 flex flex-col"
        >
          <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)]">
            <div className="flex items-center space-x-2 text-[var(--accent-blue)]">
              <History className="w-5 h-5" />
              <h2 className="font-bold">Version History</h2>
            </div>
            <button 
              onClick={toggleHistorySidebar}
              className="p-1 hover:bg-[var(--bg-hover)] rounded text-[var(--text-muted)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {history.length === 0 ? (
              <div className="text-center text-[var(--text-muted)] py-8 text-sm">
                <Clock className="w-8 h-8 mx-auto mb-3 opacity-50" />
                <p>No history available.</p>
                <p className="mt-1 text-xs">Changes to tables will appear here.</p>
              </div>
            ) : (
              history.map((item, index) => (
                <div 
                  key={item.id}
                  className={`p-3 rounded-lg border cursor-pointer transition-all ${
                    selectedVersion === item.id 
                      ? "bg-[var(--bg-elevated)] border-[var(--accent-blue)] shadow-[0_0_10px_var(--accent-blue-glow)]" 
                      : "bg-[var(--bg-primary)] border-[var(--surface-border)] hover:border-[var(--text-muted)]"
                  }`}
                  onClick={() => setSelectedVersion(selectedVersion === item.id ? null : item.id)}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-medium text-sm text-[var(--text-primary)]">{item.description}</h4>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {new Date(item.timestamp).toLocaleString()}
                      </p>
                    </div>
                    {index === 0 && selectedVersion !== item.id && (
                      <span className="text-[10px] bg-[var(--accent-blue)]/20 text-[var(--accent-blue)] px-2 py-0.5 rounded-full font-medium">
                        Latest
                      </span>
                    )}
                  </div>

                  {selectedVersion === item.id && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      className="mt-3 pt-3 border-t border-[var(--surface-border)]"
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRevert(item.id);
                        }}
                        className="w-full flex items-center justify-center space-x-2 bg-[var(--accent-blue)]/10 hover:bg-[var(--accent-blue)]/20 text-[var(--accent-blue)] border border-[var(--accent-blue)]/30 rounded py-1.5 text-xs font-medium transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Revert to this version</span>
                      </button>
                    </motion.div>
                  )}
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}

      {/* Diff View Modal */}
      {selectedVersion && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-6xl p-0 flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] h-[85vh]">
            <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-[var(--bg-elevated)] rounded-t-xl">
              <div className="flex items-center space-x-2">
                <History className="w-5 h-5 text-[var(--accent-blue)]" />
                <h2 className="text-lg font-bold text-[var(--text-primary)]">Version Diff</h2>
                <span className="text-sm text-[var(--text-muted)] ml-2">
                  Comparing current schema with "{selectedItem.description}"
                </span>
              </div>
              <button 
                onClick={() => setSelectedVersion(null)}
                className="p-1 hover:bg-[var(--bg-hover)] rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 flex overflow-hidden">
              <div className="flex-1 flex flex-col border-r border-[var(--surface-border)]">
                <div className="px-4 py-2 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] text-xs font-bold text-[var(--text-muted)] flex justify-between items-center">
                  <span>Selected Version: {new Date(selectedItem.timestamp).toLocaleString()}</span>
                  <button
                    onClick={() => handleRevert(selectedItem.id)}
                    className="flex items-center space-x-1 text-[var(--accent-blue)] hover:text-[var(--accent-blue-hover)] bg-[var(--accent-blue)]/10 hover:bg-[var(--accent-blue)]/20 px-2 py-1 rounded text-xs transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Revert</span>
                  </button>
                </div>
                <div className="flex-1 relative">
                  <Editor
                    height="100%"
                    defaultLanguage="pgsql"
                    theme={resolvedTheme === "light" ? "vs-light" : "vs-dark"}
                    value={historySql}
                    options={{
                      readOnly: true,
                      minimap: { enabled: false },
                      padding: { top: 16 },
                      fontSize: 14,
                      fontFamily: "JetBrains Mono, monospace",
                      scrollBeyondLastLine: false,
                    }}
                  />
                </div>
              </div>
              
              <div className="flex-1 flex flex-col">
                <div className="px-4 py-2 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] text-xs font-bold text-[var(--text-muted)]">
                  Current State
                </div>
                <div className="flex-1 relative">
                  <Editor
                    height="100%"
                    defaultLanguage="pgsql"
                    theme={resolvedTheme === "light" ? "vs-light" : "vs-dark"}
                    value={currentSql}
                    options={{
                      readOnly: true,
                      minimap: { enabled: false },
                      padding: { top: 16 },
                      fontSize: 14,
                      fontFamily: "JetBrains Mono, monospace",
                      scrollBeyondLastLine: false,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
