import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "../store/appStore.ts";
import { X, Code2 } from "lucide-react";
import Editor from "@monaco-editor/react";
import { toast } from "sonner";

export function SqlImportModal() {
  const { isSqlImportOpen, setSqlImportOpen, setTables, tables, connectionConfig } = useAppStore();
  const [sql, setSql] = useState("");

  
  const handleImport = async () => {
    if (!connectionConfig) {
      toast.error("You must be connected to a database to import SQL schemas.");
      return;
    }
    
    try {
      // Execute the SQL against the database
      const response = await fetch("/api/db/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: connectionConfig, sql })
      });
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || "Execution failed");
      }
      
      // SQL executed successfully, now re-introspect
      const introRes = await fetch("/api/schema/introspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(connectionConfig)
      });
      const introData = await introRes.json();
      if (!introData.success) {
        throw new Error(introData.error || "Introspection failed");
      }
      
      setTables(introData.schema.tables);
      toast.success("SQL imported and schema updated successfully!");
      setSqlImportOpen(false);
      setSql("");
    } catch(err: any) {
      toast.error("Execution error: " + err.message);
    }
  };

  if (!isSqlImportOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      >
        <div className="glass-panel w-full max-w-3xl flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] h-[70vh]">
          <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-[var(--bg-elevated)] rounded-t-xl">
            <div className="flex items-center space-x-2">
              <Code2 className="w-5 h-5 text-[var(--accent-blue)]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Import SQL Schema</h2>
            </div>
            <button onClick={() => setSqlImportOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-hidden">
            <Editor
              height="100%"
              defaultLanguage="pgsql"
              theme="vs-dark"
              value={sql}
              onChange={(v) => setSql(v || "")}
              options={{
                minimap: { enabled: false },
                padding: { top: 16 },
                fontSize: 14,
                fontFamily: "JetBrains Mono, monospace"
              }}
            />
          </div>

          <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-secondary)] flex justify-end space-x-3 rounded-b-xl">
            <button
              onClick={() => setSqlImportOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-[var(--text-primary)] rounded transition-colors"
            >
              Import
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
