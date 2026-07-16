/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from "react";
import { Toaster } from "sonner";
import { Database } from "lucide-react";
import { useAppStore } from "./store/appStore.ts";
import { Header } from "./components/Header.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { ERDCanvas } from "./components/ERDCanvas.tsx";
import { ConnectionModal } from "./components/ConnectionModal.tsx";
import { AIPanel } from "./components/AIPanel.tsx";
import { TableWizard } from "./components/TableWizard.tsx";
import { QueryEditor } from "./components/QueryEditor.tsx";
import { CodeView } from "./components/CodeView.tsx";
import { introspectDbSchema } from "./lib/api.ts";
import { toast } from "sonner";
import { SqlImportModal } from "./components/SqlImportModal.tsx";
import { SettingsModal } from "./components/SettingsModal.tsx";
import { DeployModal } from "./components/DeployModal.tsx";
import { RelationshipModal } from "./components/RelationshipModal.tsx";
import { HistorySidebar } from "./components/HistorySidebar.tsx";
import { AIBuildFab } from "./components/AIBuildFab.tsx";

export default function App() {
  const { isConnected, viewMode, theme, connectionConfig, setTables } = useAppStore();


  useEffect(() => {
    const handleRefresh = async () => {
      if (isConnected && connectionConfig) {
        toast.info("Refreshing schema...");
        try {
          const result = await introspectDbSchema(connectionConfig);
          if (result.success) {
            setTables(result.tables, "AI Refreshed Schema");
            toast.success("Schema refreshed successfully");
          } else {
            toast.error("Failed to refresh schema");
          }
        } catch (e) {
          toast.error("Error refreshing schema");
        }
      } else {
        toast.info("Mock refresh (no DB connected)");
      }
    };
    
    window.addEventListener('ai_refresh_erd', handleRefresh);
    return () => {
      window.removeEventListener('ai_refresh_erd', handleRefresh);
    };
  }, [isConnected, connectionConfig, setTables]);

  useEffect(() => {
    const applyTheme = () => {
      if (theme === "dark") {
        document.body.classList.remove("light-mode");
      } else if (theme === "light") {
        document.body.classList.add("light-mode");
      } else {
        // system
        const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
        if (prefersLight) {
          document.body.classList.add("light-mode");
        } else {
          document.body.classList.remove("light-mode");
        }
      }
    };

    applyTheme();

    if (theme === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
      const handler = () => applyTheme();
      mediaQuery.addEventListener("change", handler);
      return () => mediaQuery.removeEventListener("change", handler);
    }
  }, [theme]);

  return (
    <div className="flex flex-col w-screen h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] font-sans overflow-hidden">
      <Header />
      
      <div className="flex flex-1 overflow-hidden relative">
        <Sidebar />
        
        <main className="flex-1 relative">
          {isConnected ? (
            <>
              <div className="w-full h-full" style={{ display: viewMode === "erd" ? 'block' : 'none' }}>
                <ERDCanvas />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "query" ? 'block' : 'none' }}>
                <QueryEditor />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "code" ? 'block' : 'none' }}>
                <CodeView />
              </div>
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[var(--bg-primary)]">
              <div className="text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-[var(--surface-glass)] border border-[var(--surface-border)] flex items-center justify-center mx-auto shadow-2xl">
                  <Database className="w-8 h-8 text-[var(--accent-blue)]" />
                </div>
                <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">SchemaForge</h2>
                <p className="text-[var(--text-muted)] max-w-sm mx-auto">
                  A Figma-like visual database designer that operates directly inside PostgreSQL.
                </p>
              </div>
            </div>
          )}
        </main>
        
        <AIPanel />
        <HistorySidebar />
        <AIBuildFab />
      </div>

      {!isConnected && <ConnectionModal />}
      {isConnected && <TableWizard />}
      {isConnected && <SqlImportModal />}
      {isConnected && <DeployModal />}
      {isConnected && <RelationshipModal />}
      <SettingsModal />
      
      <Toaster 
        theme="dark" 
        position="bottom-right"
        toastOptions={{
          className: "glass-panel text-[var(--text-primary)] border-[var(--surface-border)]",
        }}
      />
    </div>
  );
}
