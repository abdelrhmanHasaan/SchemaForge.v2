import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Editor from "@monaco-editor/react";
import { Icon } from "../ui/Icon";

import { useAppStore } from "../../store/appStore";
import { generateSchemaSql } from "../../lib/sql/generateSql";
import { deployDraftSchema } from "../../lib/deploy";

/** Review the generated DDL and push it to PostgreSQL in one transaction. */
export function DeployModal() {
  const isDeployModalOpen = useAppStore((s) => s.isDeployModalOpen);
  const setDeployModalOpen = useAppStore((s) => s.setDeployModalOpen);
  const tables = useAppStore((s) => s.tables);

  const [isDeploying, setIsDeploying] = useState(false);

  const sql = useMemo(() => generateSchemaSql(tables), [tables]);

  if (!isDeployModalOpen) return null;

  const handleDeploy = async () => {
    setIsDeploying(true);
    try {
      const ok = await deployDraftSchema({ toastId: "modal-deploy" });
      if (ok) setDeployModalOpen(false);
    } finally {
      setIsDeploying(false);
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
        <div className="glass-panel w-full max-w-4xl flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] h-[80vh]">
          <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-[var(--bg-elevated)] rounded-t-xl">
            <div className="flex items-center space-x-2">
              <Icon name="play" size={20} className="text-[var(--accent-blue)]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">Review & Deploy Schema</h2>
            </div>
            <button
              onClick={() => setDeployModalOpen(false)}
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
              options={{
                readOnly: true,
                minimap: { enabled: false },
                padding: { top: 16 },
                fontSize: 14,
                fontFamily: "JetBrains Mono, monospace",
              }}
            />
          </div>

          <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-secondary)] flex justify-between items-center rounded-b-xl gap-3">
            <div className="text-sm text-[var(--text-muted)]">
              Runs in a single transaction — all statements succeed or nothing changes. Safe to re-run.
            </div>
            <div className="flex space-x-3 flex-shrink-0">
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
                className="flex items-center space-x-2 px-4 py-2 text-sm font-medium bg-[var(--accent-green)] hover:brightness-110 text-white rounded transition-all disabled:opacity-50"
              >
                <Icon name="play" size={16} />
                <span>{isDeploying ? "Deploying..." : "Submit / Deploy"}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
