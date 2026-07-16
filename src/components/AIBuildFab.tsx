import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAIAgentStore } from "../store/aiAgentStore.ts";
import { useAppStore } from "../store/appStore.ts";
import { deployAndSync } from "../lib/api.ts";
import { generateSchemaSql } from "../lib/generateSql.ts";
import { Zap, CheckCircle2, ChevronUp, ChevronDown, Rocket, X, Database } from "lucide-react";
import { toast } from "sonner";

/**
 * Floating "Build" button that pops up on the main canvas
 * when the AI has pending (unapplied) schema actions.
 * Lets the user quickly apply all pending actions without opening the chat panel.
 */
export function AIBuildFab() {
  const { messages, appliedActions, markActionApplied } = useAIAgentStore();
  const { setTables, setViewMode, setSettingsOpen, setTableWizardOpen, setSqlImportOpen, setDeployModalOpen } = useAppStore();
  const { isAIPanelOpen } = useAppStore();
  const [isExpanded, setIsExpanded] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  // Collect all pending (unapplied) actions across all messages
  const pendingActions = useMemo(() => {
    const pending: { msgId: string; actionIdx: number; action: any; key: string }[] = [];
    messages.forEach((msg) => {
      if (msg.role !== "assistant" || !msg.toolCalls) return;
      msg.toolCalls.forEach((action: any, idx: number) => {
        const key = `${msg.id}-${idx}`;
        if (!appliedActions.has(key) && !dismissed.has(key)) {
          pending.push({ msgId: msg.id, actionIdx: idx, action, key });
        }
      });
    });
    return pending;
  }, [messages, appliedActions, dismissed]);

  // Execute a single action (duplicated logic from AIPanel — kept minimal)
  const executeAction = (action: any) => {
    const appStore = useAppStore.getState();
    switch (action.type) {
      case "create_table":
      case "alter_table":
      case "modify_table": {
        const currentTables = [...appStore.tables];
        const idx = currentTables.findIndex(t => t.name === action.payload.name);
        
        const existingTable = idx >= 0 ? currentTables[idx] : null;
        
        let mergedColumns = action.type === "create_table" ? [] : (existingTable ? [...existingTable.columns] : []);
        if (action.payload.columns) {
          action.payload.columns.forEach((newCol: any) => {
            const colIdx = mergedColumns.findIndex(c => c.name === newCol.name);
            const formattedCol = {
              name: newCol.name,
              type: newCol.type || "text",
              nullable: newCol.nullable ?? true,
              default: newCol.default || "",
              maxLength: newCol.maxLength || 0,
              isPrimaryKey: newCol.isPrimaryKey || false,
              isUnique: newCol.isUnique || false,
              isIndex: newCol.isIndex || false,
            };
            if (colIdx >= 0) mergedColumns[colIdx] = formattedCol;
            else mergedColumns.push(formattedCol);
          });
        }

        let mergedFks = action.type === "create_table" ? [] : (existingTable ? [...(existingTable.foreignKeys || [])] : []);
        if (action.payload.foreignKeys) {
          action.payload.foreignKeys.forEach((newFk: any) => {
             const fkIdx = mergedFks.findIndex(f => f.constraintName === newFk.constraintName || (f.columnName === newFk.columnName && f.foreignTableName === newFk.foreignTableName));
             const formattedFk = {
              constraintName: newFk.constraintName || `fk_${action.payload.name}_${newFk.columnName}`,
              columnName: newFk.columnName,
              foreignTableName: newFk.foreignTableName,
              foreignColumnName: newFk.foreignColumnName,
              onDelete: newFk.onDelete || "NO ACTION",
              onUpdate: newFk.onUpdate || "NO ACTION",
            };
            if (fkIdx >= 0) mergedFks[fkIdx] = formattedFk;
            else mergedFks.push(formattedFk);
          });
        }

        const tableData = { name: action.payload.name, columns: mergedColumns, foreignKeys: mergedFks };
        if (idx >= 0) currentTables[idx] = tableData;
        else currentTables.push(tableData);
        appStore.setTables(currentTables, `${action.type === "create_table" ? "Created" : "Modified"} table ${action.payload.name}`);
        break;
      }
      case "rename_table": {
        const currentTables = appStore.tables.map(t =>
          t.name === action.payload.oldName ? { ...t, name: action.payload.newName } : t
        );
        appStore.setTables(currentTables, `Renamed table ${action.payload.oldName} → ${action.payload.newName}`);
        break;
      }
      case "drop_table":
      case "delete_table": {
        appStore.setTables(
          appStore.tables.filter(t => t.name !== action.payload.name),
          `Dropped table ${action.payload.name}`
        );
        break;
      }
      case "create_relationship": {
        const currentTables = [...appStore.tables];
        const srcIdx = currentTables.findIndex(t => t.name === action.payload.sourceTable);
        if (srcIdx >= 0) {
          const table = { ...currentTables[srcIdx] };
          table.foreignKeys = [...(table.foreignKeys || []), {
            constraintName: `fk_${action.payload.sourceTable}_${action.payload.columnName}`,
            columnName: action.payload.columnName,
            foreignTableName: action.payload.foreignTableName,
            foreignColumnName: action.payload.foreignColumnName,
            onDelete: action.payload.onDelete || "NO ACTION",
            onUpdate: action.payload.onUpdate || "NO ACTION",
          }];
          currentTables[srcIdx] = table;
          appStore.setTables(currentTables, `Added FK on ${action.payload.sourceTable}.${action.payload.columnName}`);
        }
        break;
      }
      case "recommendation": {
        if (action.payload?.fixActions) {
          action.payload.fixActions.forEach((fa: any) => executeAction(fa));
        }
        break;
      }
      case "navigate":
      case "change_view_mode": {
        appStore.setViewMode(action.payload.view || action.payload.mode);
        break;
      }
      case "execute_sql": {
        appStore.setQuerySql(action.payload.sql);
        appStore.setViewMode("query");
        break;
      }
      case "refresh_schema": {
        window.dispatchEvent(new Event('ai_refresh_erd'));
        break;
      }
    }
  };

  const getActionLabel = (action: any): string => {
    switch (action.type) {
      case "create_table": return `Create "${action.payload?.name}"`;
      case "alter_table":
      case "modify_table": return `Modify "${action.payload?.name}"`;
      case "drop_table":
      case "delete_table": return `Drop "${action.payload?.name}"`;
      case "create_relationship": return `FK → ${action.payload?.foreignTableName}`;
      case "recommendation": return action.payload?.title || "Recommendation";
      default: return action.type;
    }
  };

  const getActionEmoji = (action: any): string => {
    switch (action.type) {
      case "create_table": return "🗃️";
      case "alter_table":
      case "modify_table": return "✏️";
      case "drop_table":
      case "delete_table": return "🗑️";
      case "create_relationship": return "🔗";
      case "recommendation": return "💡";
      default: return "⚙️";
    }
  };

  // Apply a single pending action
  const handleApplyOne = (item: typeof pendingActions[0]) => {
    executeAction(item.action);
    markActionApplied(item.key);
    toast.success(`Applied: ${getActionLabel(item.action)}`);
  };

  // Apply all pending actions
  const handleApplyAll = () => {
    let count = 0;
    pendingActions.forEach((item) => {
      executeAction(item.action);
      markActionApplied(item.key);
      count++;
    });
    toast.success(`Applied ${count} actions to ERD`);
    setIsExpanded(false);
  };

  // Deploy all pending actions to the live database
  const handleDeployAll = async () => {
    const appState = useAppStore.getState();
    if (!appState.isConnected || !appState.connectionConfig) {
      toast.error("Not connected to a database. Connect first to deploy.");
      return;
    }

    // Apply all actions to local store first
    handleApplyAll();

    // Generate SQL and deploy
    const currentTables = useAppStore.getState().tables;
    const sql = generateSchemaSql(currentTables);
    if (!sql.trim()) {
      toast.error("No schema to deploy.");
      return;
    }

    toast.loading("Deploying to database...", { id: "fab-deploy" });
    try {
      const { deployResult, introspectResult } = await deployAndSync(appState.connectionConfig, sql);
      if (!deployResult.success) {
        toast.error(`Deploy failed: ${deployResult.error}`, { id: "fab-deploy" });
        return;
      }

      if (introspectResult?.success) {
        useAppStore.getState().setTables(introspectResult.schema.tables, "Deployed & synced from live DB");
      }

      useAppStore.getState().setViewMode("erd");
      toast.success(`Schema deployed! ${currentTables.length} tables synced.`, { id: "fab-deploy" });
    } catch (err: any) {
      toast.error(`Deploy error: ${err.message}`, { id: "fab-deploy" });
    }
  };

  // Dismiss a single action
  const handleDismiss = (key: string) => {
    setDismissed(prev => new Set(prev).add(key));
  };

  // Don't show if panel is open (actions visible in panel), or nothing pending
  if (isAIPanelOpen || pendingActions.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.9 }}
        transition={{ type: "spring", damping: 20, stiffness: 300 }}
        className="fixed bottom-6 right-6 z-50 flex flex-col items-end"
      >
        {/* Expanded panel showing individual actions */}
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
                  <Zap className="w-3.5 h-3.5 text-[var(--accent-purple)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">Pending Actions</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--accent-purple)]/20 text-[var(--accent-purple)] font-bold">
                    {pendingActions.length}
                  </span>
                </div>
                <button
                  onClick={() => setIsExpanded(false)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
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
                    <span className="text-sm flex-shrink-0">{getActionEmoji(item.action)}</span>
                    <span className="text-[10px] font-medium text-[var(--text-primary)] flex-1 truncate leading-tight">
                      {getActionLabel(item.action)}
                    </span>
                    <button
                      onClick={() => handleApplyOne(item)}
                      className="implement-btn flex items-center space-x-1 px-2 py-0.5 rounded text-[9px] font-bold text-white flex-shrink-0"
                    >
                      <Zap className="w-2.5 h-2.5" />
                      <span>Apply</span>
                    </button>
                    <button
                      onClick={() => handleDismiss(item.key)}
                      className="text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-colors flex-shrink-0 opacity-0 group-hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </motion.div>
                ))}
              </div>

              {/* Apply All + Deploy footer */}
              {pendingActions.length > 1 && (
                <div className="px-2 pb-2 space-y-1.5">
                  <button
                    onClick={handleApplyAll}
                    className="implement-btn implement-btn-green w-full py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Apply All ({pendingActions.length})</span>
                  </button>
                  {useAppStore.getState().isConnected && useAppStore.getState().connectionConfig && (
                    <button
                      onClick={handleDeployAll}
                      className="w-full py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white transition-all"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>⚡ Apply to Database</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main FAB button */}
        <motion.button
          onClick={() => {
            if (pendingActions.length === 1) {
              // Single action — apply directly
              handleApplyOne(pendingActions[0]);
            } else {
              // Multiple — toggle expanded panel
              setIsExpanded(!isExpanded);
            }
          }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="implement-btn flex items-center space-x-2 px-4 py-3 rounded-2xl text-white shadow-2xl"
        >
          <Zap className="w-5 h-5" />
          <span className="text-sm font-bold">
            {pendingActions.length === 1 
              ? `Build: ${getActionLabel(pendingActions[0].action)}`
              : `Build Schema (${pendingActions.length})`
            }
          </span>
          {pendingActions.length > 1 && (
            isExpanded 
              ? <ChevronDown className="w-4 h-4" />
              : <ChevronUp className="w-4 h-4" />
          )}
        </motion.button>
      </motion.div>
    </AnimatePresence>
  );
}
