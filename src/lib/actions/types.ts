/** Typed AI agent actions emitted by SQLTRONE and executed by the executor. */

export type AIActionType =
  // schema
  | "create_table"
  | "alter_table"
  | "modify_table"
  | "rename_table"
  | "drop_table"
  | "delete_table"
  | "create_relationship"
  // sql / deploy
  | "execute_sql"
  | "deploy_to_db"
  | "sync_erd"
  | "refresh_schema"
  // navigation
  | "navigate"
  | "change_view_mode"
  | "select_node"
  | "zoom_canvas"
  | "center_canvas"
  // ui
  | "open_modal"
  | "clear_conversation"
  // advisory
  | "recommendation";

export interface AIAction {
  type: AIActionType;
  payload: any;
}

/** Action categories used by the phased applier. */
export const TABLE_ACTION_TYPES = new Set([
  "create_table",
  "alter_table",
  "modify_table",
  "rename_table",
  "drop_table",
  "delete_table",
]);

export const RELATION_ACTION_TYPES = new Set(["create_relationship"]);

export interface CategorizedActions {
  regular: { action: AIAction; idx: number }[];
  recommendations: { action: AIAction; idx: number }[];
  hasDeployAction: boolean;
}

export function categorizeActions(actions: AIAction[]): CategorizedActions {
  const regular: { action: AIAction; idx: number }[] = [];
  const recommendations: { action: AIAction; idx: number }[] = [];
  let hasDeployAction = false;

  actions.forEach((action, idx) => {
    if (action.type === "recommendation") {
      recommendations.push({ action, idx });
    } else if (action.type === "deploy_to_db") {
      hasDeployAction = true;
    } else {
      regular.push({ action, idx });
    }
  });

  return { regular, recommendations, hasDeployAction };
}
