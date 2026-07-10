import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "../store/appStore.ts";
import { X, Server, Play } from "lucide-react";
import Editor from "@monaco-editor/react";
import { toast } from "sonner";

export function DeployModal() {
  const { isDeployModalOpen, setDeployModalOpen, tables, connectionConfig } = useAppStore();
  const [isDeploying, setIsDeploying] = useState(false);

  const sql = useMemo(() => {
    let output = "";
    tables.forEach(table => {
      output += `CREATE TABLE "${table.name}" (\n`;
      const colDefs = table.columns.map((col: any) => {
        let def = `  "${col.name}" ${col.type}`;
        if (!col.nullable) def += " NOT NULL";
        if (col.default) def += ` DEFAULT ${col.default}`;
        if (col.isPrimaryKey) def += " PRIMARY KEY";
        if (col.isUnique && !col.isPrimaryKey) def += " UNIQUE";
        return def;
      });
      output += colDefs.join(",\n");
      output += "\n);\n\n";

      table.columns.forEach((col: any) => {
        if (col.isIndex) {
          output += `CREATE INDEX "idx_${table.name}_${col.name}" ON "${table.name}" ("${col.name}");\n`;
        }
      });
    });

    tables.forEach(table => {
      table.foreignKeys.forEach((fk: any) => {
        output += `ALTER TABLE "${table.name}"\n`;
        output += `  ADD CONSTRAINT "${fk.constraintName}" FOREIGN KEY ("${fk.columnName}")\n`;
        output += `  REFERENCES "${fk.foreignTableName}" ("${fk.foreignColumnName}")`;
        if (fk.onDelete && fk.onDelete !== "NO ACTION") {
          output += `\n  ON DELETE ${fk.onDelete}`;
        }
        if (fk.onUpdate && fk.onUpdate !== "NO ACTION") {
          output += `\n  ON UPDATE ${fk.onUpdate}`;
        }
        output += `;\n\n`;
      });
    });

    return output;
  }, [tables]);

  const handleDeploy = async () => {
    if (!sql.trim()) {
      toast.error("No schema to deploy");
      return;
    }
    
    setIsDeploying(true);
    try {
      const response = await fetch("/api/schema/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: connectionConfig, sql }),
      });
      
      const data = await response.json();
      if (data.success) {
        toast.success("Schema successfully deployed to database!");
        setDeployModalOpen(false);
      } else {
        toast.error(data.error || "Failed to deploy schema");
      }
    } catch (err: any) {
      toast.error("Deployment failed: " + err.message);
    } finally {
      setIsDeploying(false);
    }
  };

  if (!isDeployModalOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      >
        <div className="glass-panel w-full max-w-4xl flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] h-[80vh]">
          <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-[var(--bg-elevated)] rounded-t-xl">
            <div className="flex items-center space-x-2">
              <Server className="w-5 h-5 text-[var(--accent-blue)]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Review & Deploy Schema</h2>
            </div>
            <button onClick={() => setDeployModalOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-hidden">
            <Editor
              height="100%"
              defaultLanguage="pgsql"
              theme="vs-dark"
              value={sql}
              options={{
                readOnly: true,
                minimap: { enabled: false },
                padding: { top: 16 },
                fontSize: 14,
                fontFamily: "JetBrains Mono, monospace"
              }}
            />
          </div>

          <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-secondary)] flex justify-between items-center rounded-b-xl">
            <div className="text-sm text-[var(--text-muted)]">
              This will execute the above SQL directly against the connected PostgreSQL database.
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => setDeployModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                disabled={isDeploying}
              >
                Cancel
              </button>
              <button
                onClick={handleDeploy}
                disabled={isDeploying}
                className="flex items-center space-x-2 px-4 py-2 text-sm font-medium bg-[var(--accent-green)] hover:bg-[var(--accent-green-hover)] text-[var(--text-primary)] rounded transition-colors disabled:opacity-50"
              >
                {isDeploying ? (
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isDeploying ? "Deploying..." : "Submit / Deploy"}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
