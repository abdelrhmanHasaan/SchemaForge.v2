import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Icon } from "../ui/Icon";

import { useAIAgentStore } from "../../store/aiAgentStore";
import { useAppStore } from "../../store/appStore";
import { executeAIAction, getActionIcon, getActionLabel, markApplied } from "../../lib/actions/executor";
import type { AIAction } from "../../lib/actions/types";
import { deployDraftSchema } from "../../lib/deploy";

/**
 * Floating "Build" button on the canvas. Appears when the AI has pending
 * (unapplied) schema actions so the user can apply everything with a single
 * click — or push it straight to the PostgreSQL server.
 */
export function AIBuildFab() {
  const messages = useAIAgentStore((s) => s.messages);
  const appliedActions = useAIAgentStore((s) => s.appliedActions);
  const isAIPanelOpen = useAppStore((s) => s.isAIPanelOpen);
  const isConnected = useAppStore((s) => s.isConnected);

  const [isExpanded, setIsExpanded] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const pendingActions = useMemo(() => {
    const pending: { msgId: string; actionIdx: number; action: AIAction; key: string }[] = [];
    messages.forEach((msg) => {
      if (msg.role !== "assistant" || !msg.toolCalls) return;
      msg.toolCalls.forEach((action: AIAction, idx: number) => {
        const key = `${msg.id}-${idx}`;
        if (!appliedActions.has(key) && !dismissed.has(key)) {
          pending.push({ msgId: msg.id, actionIdx: idx, action, key });
        }
      });
    });
    return pending;
  }, [messages, appliedActions, dismissed]);

  if (isAIPanelOpen || pendingActions.length === 0) return null;

  const applyOne = (item: (typeof pendingActions)[0]) => {
    executeAIAction(item.action);
    markApplied(item.key);
    toast.success(`Applied: ${getActionLabel(item.action)}`);
  };

  const applyAll = () => {
    pendingActions.forEach((item) => {
      executeAIAction(item.action);
      markApplied(item.key);
    });
    toast.success(`Applied ${pendingActions.length} actions to ERD`);
    setIsExpanded(false);
  };

  /** One-click smart pipeline: apply everything → deploy → sync ERD */
  const handleApplyToDatabase = async () => {
    applyAll();
    await deployDraftSchema({ toastId: "fab-deploy" });
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.9 }}
        transition={{ type: "spring", damping: 20, stiffness: 300 }}
        className="fixed bottom-6 right-6 z-50 flex flex-col items-end"
      >
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ type: "spring", damping: 22, stiffness: 280 }}
              className="mb-3 w-72 glass-panel rounded-xl shadow-2xl border border-[var(--surface-border)] overflow-hidden"
            >
              {/* Header */}
              <div className="px-3 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Icon name="sparkles" size={16} className="text-[var(--accent-purple)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">Pending Actions</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--accent-purple)]/20 text-[var(--accent-purple)] font-bold">
                    {pendingActions.length}
                  </span>
                </div>
                <button
                  onClick={() => setIsExpanded(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <Icon name="chevron-right" size={16} className="rotate-90" />
                </button>
              </div>

              {/* Action list */}
              <div className="max-h-64 overflow-y-auto p-2 space-y-1.5">
                {pendingActions.map((item) => (
                  <motion.div
                    key={item.key}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex items-center space-x-2 px-2.5 py-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--surface-border)] hover:border-[var(--accent-purple)]/30 transition-all group"
                  >
                    <span className="text-sm flex-shrink-0">{getActionIcon(item.action)}</span>
                    <span className="text-[10px] font-medium text-[var(--text-primary)] flex-1 truncate leading-tight">
                      {getActionLabel(item.action)}
                    </span>
                    <button
                      onClick={() => applyOne(item)}
                      className="implement-btn flex items-center space-x-1 px-2 py-0.5 rounded text-[9px] font-bold text-white flex-shrink-0"
                    >
                      <Icon name="check" size={12} />
                      <span>Apply</span>
                    </button>
                    <button
                      onClick={() => setDismissed((prev) => new Set(prev).add(item.key))}
                      className="text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-colors flex-shrink-0 opacity-0 group-hover:opacity-100"
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </motion.div>
                ))}
              </div>

              {/* Footer */}
              {pendingActions.length > 1 && (
                <div className="px-2 pb-2 space-y-1.5">
                  <button
                    onClick={applyAll}
                    className="implement-btn implement-btn-green w-full py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 text-white"
                  >
                    <Icon name="check" size={16} />
                    <span>Apply All ({pendingActions.length})</span>
                  </button>
                  {isConnected && useAppStore.getState().connectionConfig && (
                    <button
                      onClick={handleApplyToDatabase}
                      className="w-full py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white transition-all"
                    >
                      <Icon name="play" size={16} />
                      <span>⚡ Apply to Database</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main FAB */}
        <motion.button
          onClick={() => {
            if (pendingActions.length === 1) {
              applyOne(pendingActions[0]);
            } else {
              setIsExpanded(!isExpanded);
            }
          }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="implement-btn flex items-center space-x-2 px-4 py-3 rounded-2xl text-white shadow-2xl"
        >
          <Icon name="sparkles" size={20} />
          <span className="text-sm font-bold">
            {pendingActions.length === 1
              ? `Build: ${getActionLabel(pendingActions[0].action)}`
              : `Build Schema (${pendingActions.length})`}
          </span>
          {pendingActions.length > 1 &&
            (isExpanded ? <Icon name="chevron-right" size={16} className="rotate-90" /> : <Icon name="chevron-right" size={16} className="-rotate-90" />)}
        </motion.button>
      </motion.div>
    </AnimatePresence>
  );
}
