/**
 * Central registry of custom window events used to decouple components
 * (e.g. AI panel → canvas, AI panel → query editor).
 */
export const AppEvents = {
  /** Ask App to re-introspect the live DB and refresh the ERD */
  refreshErd: "sf_refresh_erd",
  /** Load SQL into the query editor and optionally execute it (detail = sql string) */
  executeSql: "sf_execute_sql",
  /** Focus the Monaco editor in the query view */
  focusEditor: "sf_focus_editor",
  /** Zoom the ERD canvas to a level (detail = number) */
  zoomCanvas: "sf_zoom_canvas",
  /** Fit all nodes in the ERD canvas */
  centerCanvas: "sf_center_canvas",
  /** Center + highlight a table node (detail = table name) */
  selectNode: "sf_select_node",
} as const;

export function dispatchEvent(name: string, detail?: unknown): void {
  window.dispatchEvent(detail === undefined ? new Event(name) : new CustomEvent(name, { detail }));
}
