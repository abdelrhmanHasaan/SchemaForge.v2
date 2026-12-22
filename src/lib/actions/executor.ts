import { useAppStore } from "../../store/appStore";
import { useAIAgentStore } from "../../store/aiAgentStore";
import type { SchemaTable, ViewMode } from "../../types/schema";
import {
  TABLE_ACTION_TYPES,
  RELATION_ACTION_TYPES,
  categorizeActions,
  type AIAction,
} from "./types";

/* ------------------------------------------------------------------ */
/* Single source of truth for executing an AI action against the app.  */
/* Previously duplicated in AIPanel + AIBuildFab — now shared.         */
/* ------------------------------------------------------------------ */

function normalizeColumn(col: any) {
  return {
    name: col.name,
    type: col.type || "text",
    nullable: col.nullable ?? true,
    default: col.default || "",
    maxLength: col.maxLength || 0,
    isPrimaryKey: !!col.isPrimaryKey,
    isUnique: !!col.isUnique,
    isIndex: !!col.isIndex,
  };
}

function normalizeForeignKey(fk: any, tableName: string) {
  return {
    constraintName: fk.constraintName || `fk_${tableName}_${fk.columnName}`,
    columnName: fk.columnName,
    foreignTableName: fk.foreignTableName,
    foreignColumnName: fk.foreignColumnName,
    onDelete: fk.onDelete || "NO ACTION",
    onUpdate: fk.onUpdate || "NO ACTION",
  };
}

/** Creates or merges a table in the draft schema. */
function upsertTable(payload: any, mode: "create" | "merge") {
  const app = useAppStore.getState();
  const tables = [...app.tables];
  const idx = tables.findIndex((t) => t.name === payload.name);
  const existing = idx >= 0 ? tables[idx] : null;

  const columns = mode === "create" ? [] : existing ? [...existing.columns] : [];
  if (payload.columns) {
    payload.columns.forEach((newCol: any) => {
      const formatted = normalizeColumn(newCol);
      const colIdx = columns.findIndex((c) => c.name === formatted.name);
      if (colIdx >= 0) columns[colIdx] = formatted;
      else columns.push(formatted);
    });
  }

  const foreignKeys = mode === "create" ? [] : existing ? [...(existing.foreignKeys || [])] : [];
  if (payload.foreignKeys) {
    payload.foreignKeys.forEach((newFk: any) => {
      const formatted = normalizeForeignKey(newFk, payload.name);
      const fkIdx = foreignKeys.findIndex(
        (f) =>
          f.constraintName === formatted.constraintName ||
          (f.columnName === formatted.columnName && f.foreignTableName === formatted.foreignTableName),
      );
      if (fkIdx >= 0) foreignKeys[fkIdx] = formatted;
      else foreignKeys.push(formatted);
    });
  }

  const tableData: SchemaTable = { name: payload.name, columns, foreignKeys };
  if (idx >= 0) tables[idx] = tableData;
  else tables.push(tableData);

  app.setTables(tables, `${mode === "create" ? "Created" : "Modified"} table ${payload.name}`);
}

/**
 * Executes one AI action. Returns true when the action changed the schema
 * or UI, false when it was a no-op / handled elsewhere.
 */
export function executeAIAction(action: AIAction): boolean {
  const app = useAppStore.getState();
  const ai = useAIAgentStore.getState();

  switch (action?.type) {
    case "create_table":
      upsertTable(action.payload, "create");
      return true;

    case "alter_table":
    case "modify_table":
      upsertTable(action.payload, "merge");
      return true;

    case "rename_table": {
      const tables = app.tables.map((t) =>
        t.name === action.payload.oldName ? { ...t, name: action.payload.newName } : t,
      );
      // Keep FK references pointing at the new name
      const remapped = tables.map((t) => ({
        ...t,
        foreignKeys: t.foreignKeys.map((fk) =>
          fk.foreignTableName === action.payload.oldName
            ? { ...fk, foreignTableName: action.payload.newName }
            : fk,
        ),
      }));
      app.setTables(remapped, `Renamed ${action.payload.oldName} → ${action.payload.newName}`);
      return true;
    }

    case "drop_table":
    case "delete_table": {
      app.setTables(
        app.tables.filter((t) => t.name !== action.payload.name),
        `Dropped table ${action.payload.name}`,
      );
      return true;
    }

    case "create_relationship": {
      const p = action.payload;
      if (!app.tables.some((t) => t.name === p.sourceTable)) return false;
      const tables = app.tables.map((t) =>
        t.name === p.sourceTable
          ? {
              ...t,
              foreignKeys: [
                ...t.foreignKeys.filter(
                  (f) => f.constraintName !== `fk_${p.sourceTable}_${p.columnName}`,
                ),
                {
                  constraintName: `fk_${p.sourceTable}_${p.columnName}`,
                  columnName: p.columnName,
                  foreignTableName: p.foreignTableName,
                  foreignColumnName: p.foreignColumnName,
                  onDelete: p.onDelete || "NO ACTION",
                  onUpdate: p.onUpdate || "NO ACTION",
                },
              ],
            }
          : t,
      );
      app.setTables(tables, `FK on ${p.sourceTable}.${p.columnName} → ${p.foreignTableName}`);
      return true;
    }

    case "navigate":
    case "change_view_mode":
      app.setViewMode(((action.payload.view || action.payload.mode) as ViewMode) ?? "erd");
      return true;

    case "select_node":
      dispatchSelectNode(action.payload.tableName);
      return true;

    case "zoom_canvas":
      window.dispatchEvent(new CustomEvent("sf_zoom_canvas", { detail: action.payload.zoom }));
      return true;

    case "center_canvas":
      window.dispatchEvent(new Event("sf_center_canvas"));
      return true;

    case "execute_sql":
      app.setQuerySql(action.payload.sql);
      app.setViewMode("query");
      return true;

    case "open_modal":
      if (action.payload.modal === "settings") app.setSettingsOpen(true);
      if (action.payload.modal === "tableWizard") app.setTableWizardOpen(true);
      if (action.payload.modal === "sqlImport") app.setSqlImportOpen(true);
      if (action.payload.modal === "deploy") app.setDeployModalOpen(true);
      return true;

    case "refresh_schema":
    case "sync_erd":
      window.dispatchEvent(new Event("sf_refresh_erd"));
      return true;

    case "clear_conversation":
      ai.clearMessages();
      return true;

    case "recommendation":
      // Recommendations apply through their fixActions
      if (action.payload?.fixActions) {
        action.payload.fixActions.forEach((fa: AIAction) => executeAIAction(fa));
      }
      return true;

    default:
      return false;
  }
}

function dispatchSelectNode(tableName?: string) {
  if (!tableName) return;
  window.dispatchEvent(new CustomEvent("sf_select_node", { detail: tableName }));
}

export function markApplied(key: string): void {
  useAIAgentStore.getState().markActionApplied(key);
}

/**
 * Applies a batch of actions in dependency-safe phases:
 *   Phase 1 — table DDL
 *   Phase 2 — relationships/FKs (referenced tables now exist)
 *   Everything else executes inline.
 */
export function applyActionBatch(actions: AIAction[], msgId: string): void {
  const { appliedActions } = useAIAgentStore.getState();

  // Flatten recommendations into their fix actions first
  const flat: { action: AIAction; key: string }[] = [];
  actions.forEach((action, idx) => {
    const key = `${msgId}-${idx}`;
    if (appliedActions.has(key)) return;
    if (action.type === "recommendation" && action.payload?.fixActions) {
      action.payload.fixActions.forEach((fa: AIAction) => flat.push({ action: fa, key }));
      markApplied(key);
    } else {
      flat.push({ action, key });
    }
  });

  const deferredRelations: { action: AIAction; key: string }[] = [];

  flat.forEach(({ action, key }) => {
    if (TABLE_ACTION_TYPES.has(action.type)) {
      executeAIAction(action);
      markApplied(key);
    } else if (RELATION_ACTION_TYPES.has(action.type)) {
      deferredRelations.push({ action, key });
    } else {
      executeAIAction(action);
      markApplied(key);
    }
  });

  deferredRelations.forEach(({ action, key }) => {
    executeAIAction(action);
    markApplied(key);
  });
}

export function isActionApplied(msgId: string, idx: number): boolean {
  return useAIAgentStore.getState().appliedActions.has(`${msgId}-${idx}`);
}

/* ------------------------------------------------------------------ */
/* Presentation helpers shared by the panel and the floating FAB       */
/* ------------------------------------------------------------------ */

export function getActionLabel(action: AIAction): string {
  const p = action?.payload ?? {};
  switch (action?.type) {
    case "create_table":
      return `Create "${p.name}" (${p.columns?.length || 0} cols)`;
    case "alter_table":
    case "modify_table":
      return `Modify "${p.name}"`;
    case "rename_table":
      return `Rename "${p.oldName}" → "${p.newName}"`;
    case "drop_table":
    case "delete_table":
      return `Drop "${p.name}"`;
    case "create_relationship":
      return `FK: ${p.sourceTable}.${p.columnName} → ${p.foreignTableName}`;
    case "execute_sql":
      return "Run SQL query";
    case "navigate":
    case "change_view_mode":
      return `Open ${p.view || p.mode} view`;
    case "open_modal":
      return `Open ${p.modal}`;
    case "refresh_schema":
    case "sync_erd":
      return "Sync from database";
    case "clear_conversation":
      return "Clear conversation";
    case "deploy_to_db":
      return "Deploy to database";
    case "recommendation":
      return p.title || "Schema recommendation";
    default:
      return action?.type || "Unknown action";
  }
}

export function getActionIcon(action: AIAction): string {
  switch (action?.type) {
    case "create_table":
      return "🗃️";
    case "alter_table":
    case "modify_table":
      return "✏️";
    case "rename_table":
      return "📝";
    case "drop_table":
    case "delete_table":
      return "🗑️";
    case "create_relationship":
      return "🔗";
    case "execute_sql":
      return "⚡";
    case "navigate":
    case "change_view_mode":
      return "🧭";
    case "open_modal":
      return "📂";
    case "refresh_schema":
    case "sync_erd":
      return "🔄";
    case "deploy_to_db":
      return "🚀";
    case "recommendation":
      return "💡";
    default:
      return "⚙️";
  }
}

export { categorizeActions };
