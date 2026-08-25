import { useAppStore } from "../store/appStore";
import { deployAndSync } from "./api";
import { generateSchemaSql } from "./sql/generateSql";
import { toast } from "sonner";

/**
 * Shared one-click deployment pipeline used by the AI panel, the floating
 * Build FAB and the Deploy modal:
 *   draft tables → SQL → transactional deploy → re-introspect → ERD sync.
 */
export async function deployDraftSchema(options?: {
  toastId?: string;
  silent?: boolean;
}): Promise<boolean> {
  const app = useAppStore.getState();

  if (!app.isConnected || !app.connectionConfig) {
    if (!options?.silent) toast.error("Not connected to a database. Connect first to deploy.");
    return false;
  }

  const sql = generateSchemaSql(app.tables);
  if (!sql.trim()) {
    if (!options?.silent) toast.error("No schema to deploy.");
    return false;
  }

  const toastId = options?.toastId || "deploy";
  if (!options?.silent) toast.loading("Deploying to database...", { id: toastId });

  try {
    const result = await deployAndSync(app.connectionConfig, sql);
    if (!result.ok) {
      toast.error(`Deploy failed: ${result.error}`, { id: toastId });
      return false;
    }

    // Sync the ERD from the live DB introspection
    if (result.tables) {
      app.setTables(result.tables, "Deployed & synced from live DB");
    }
    app.setViewMode("erd");
    toast.success("Schema deployed successfully — ERD synced with database.", { id: toastId });
    return true;
  } catch (err: any) {
    toast.error(`Deploy error: ${err.message}`, { id: toastId });
    return false;
  }
}
