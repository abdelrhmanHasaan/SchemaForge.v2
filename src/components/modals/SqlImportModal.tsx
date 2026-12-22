import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Editor from "@monaco-editor/react";
import { toast } from "sonner";
import { Icon } from "../ui/Icon";

import { useAppStore } from "../../store/appStore";
import { introspectDbSchema, runQuery } from "../../lib/api";

/** Paste raw SQL → execute on the live DB → re-introspect into the ERD. */
export function SqlImportModal() {
  const isSqlImportOpen = useAppStore((s) => s.isSqlImportOpen);
  const setSqlImportOpen = useAppStore((s) => s.setSqlImportOpen);
  const setTables = useAppStore((s) => s.setTables);
  const connectionConfig = useAppStore((s) => s.connectionConfig);

  const [sql, setSql] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  if (!isSqlImportOpen) return null;

  const handleImport = async () => {
    if (!connectionConfig) {
      toast.error("You must be connected to a database to import SQL schemas.");
      return;
    }
    if (!sql.trim()) {
      toast.error("Paste some SQL to import.");
      return;
    }

    setIsImporting(true);
    try {
      const data = await runQuery(connectionConfig, sql);
      if (!data.success) throw new Error(data.error || "Execution failed");

      // Re-sync the ERD with the live database
      const introData = await introspectDbSchema(connectionConfig);
      if (!introData.success || !introData.schema) {
        throw new Error(introData.error || "Introspection failed");
      }

      setTables(introData.schema.tables, "SQL import");
      toast.success("SQL imported and schema updated!");
      setSqlImportOpen(false);
      setSql("");
    } catch (err: any) {
      toast.error("Execution error: " + err.message);
    } finally {
      setIsImporting(false);
    }
  };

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
              <Icon name="terminal" size={20} className="text-[var(--accent-blue)]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Import SQL Schema</h2>
            </div>
            <button
              onClick={() => setSqlImportOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Icon name="x" size={18} />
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
                fontFamily: "JetBrains Mono, monospace",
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
              disabled={isImporting}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white rounded transition-colors disabled:opacity-50"
            >
              {isImporting ? "Importing..." : "Import"}
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
