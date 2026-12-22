import { useEffect } from "react";
import { Toaster } from "sonner";
import { toast } from "sonner";
import { Icon, UiIconSprite } from "./components/ui/Icon";

import { useAppStore } from "./store/appStore";
import { Header } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { HistorySidebar } from "./components/layout/HistorySidebar";
import { ERDCanvas } from "./components/canvas/ERDCanvas";
import { AIPanel } from "./components/panels/AIPanel";
import { AIBuildFab } from "./components/panels/AIBuildFab";
import { QueryEditor } from "./components/views/QueryEditor";
import { CodeView } from "./components/views/CodeView";
import { ConnectionModal } from "./components/modals/ConnectionModal";
import { TableWizard } from "./components/modals/TableWizard";
import { SqlImportModal } from "./components/modals/SqlImportModal";
import { DeployModal } from "./components/modals/DeployModal";
import { RelationshipModal } from "./components/modals/RelationshipModal";
import { SettingsModal } from "./components/modals/SettingsModal";
import { introspectDbSchema } from "./lib/api";

export default function App() {
  const isConnected = useAppStore((s) => s.isConnected);
  const connectionConfig = useAppStore((s) => s.connectionConfig);
  const viewMode = useAppStore((s) => s.viewMode);
  const theme = useAppStore((s) => s.theme);
  const setTables = useAppStore((s) => s.setTables);

  /* AI / UI triggered full schema refresh from the live database */
  useEffect(() => {
    const handleRefresh = async () => {
      const { isConnected, connectionConfig } = useAppStore.getState();
      if (!isConnected || !connectionConfig) {
        toast.info("Not connected — nothing to refresh");
        return;
      }
      try {
        const result = await introspectDbSchema(connectionConfig);
        if (result.success && result.schema) {
          setTables(result.schema.tables, "Synced from live DB");
          toast.success("Schema refreshed successfully");
        } else {
          toast.error("Failed to refresh schema");
        }
      } catch {
        toast.error("Error refreshing schema");
      }
    };

    window.addEventListener("sf_refresh_erd", handleRefresh);
    return () => window.removeEventListener("sf_refresh_erd", handleRefresh);
  }, [setTables]);

  /* Theme application */
  useEffect(() => {
    const applyTheme = () => {
      const prefersLight =
        theme === "system" && window.matchMedia("(prefers-color-scheme: light)").matches;
      document.body.classList.toggle("light-mode", theme === "light" || prefersLight);
    };

    applyTheme();

    if (theme === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
      mediaQuery.addEventListener("change", applyTheme);
      return () => mediaQuery.removeEventListener("change", applyTheme);
    }
  }, [theme]);

  return (
    <div className="flex flex-col w-screen h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] font-sans overflow-hidden">
      <UiIconSprite />
      <Header />

      <div className="flex flex-1 overflow-hidden relative">
        <Sidebar />

        <main className="flex-1 relative">
          {isConnected ? (
            <>
              {/* Views stay mounted so canvas positions and editor state persist */}
              <div className="w-full h-full" style={{ display: viewMode === "erd" ? "block" : "none" }}>
                <ERDCanvas />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "query" ? "block" : "none" }}>
                <QueryEditor />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "code" ? "block" : "none" }}>
                <CodeView />
              </div>
            </>
          ) : (
            <WelcomeScreen />
          )}
        </main>

        <AIPanel />
        <HistorySidebar />
        <AIBuildFab />
      </div>

      {!isConnected && <ConnectionModal />}
      {isConnected && (
        <>
          <TableWizard />
          <SqlImportModal />
          <DeployModal />
          <RelationshipModal />
        </>
      )}
      <SettingsModal />

      <Toaster
        position="bottom-right"
        toastOptions={{
          className: "glass-panel text-[var(--text-primary)] border-[var(--surface-border)]",
        }}
      />
    </div>
  );
}

function WelcomeScreen() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-[var(--bg-primary)]">
      <div className="text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-[var(--surface-glass)] border border-[var(--surface-border)] flex items-center justify-center mx-auto shadow-2xl">
          <Icon name="table" size={28} className="text-[var(--accent-blue)]" />
        </div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">SchemaForge</h2>
        <p className="text-[var(--text-muted)] max-w-sm mx-auto">
          Design PostgreSQL schemas visually — drag tables, draw relationships with your mouse,
          or just describe your idea and let the AI architect build it.
        </p>
      </div>
    </div>
  );
}
