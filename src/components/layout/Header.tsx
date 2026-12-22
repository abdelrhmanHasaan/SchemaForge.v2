import { toast } from "sonner";
import {
  Code2,
  Database,
  History,
  LogOut,
  Plus,
  Server,
  Settings,
  Sparkles,
} from "lucide-react";

import { useAppStore } from "../../store/appStore";

export function Header() {
  const isConnected = useAppStore((s) => s.isConnected);
  const connectionConfig = useAppStore((s) => s.connectionConfig);
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const toggleAIPanel = useAppStore((s) => s.toggleAIPanel);
  const toggleHistorySidebar = useAppStore((s) => s.toggleHistorySidebar);
  const setConnected = useAppStore((s) => s.setConnected);
  const setTables = useAppStore((s) => s.setTables);
  const setTableWizardOpen = useAppStore((s) => s.setTableWizardOpen);
  const setSqlImportOpen = useAppStore((s) => s.setSqlImportOpen);
  const setDeployModalOpen = useAppStore((s) => s.setDeployModalOpen);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);

  const handleDisconnect = () => {
    setConnected(false, null);
    setTables([]);
    toast("Disconnected — draft schema cleared");
  };

  const viewButton = (mode: "erd" | "query" | "code", label: string, short: string) => (
    <button
      onClick={() => setViewMode(mode)}
      className={`px-4 py-1.5 text-xs font-mono uppercase tracking-wider transition-all duration-200 ${
        mode === "code" ? "border-l border-[var(--surface-border)]" : ""
      } ${
        viewMode === mode
          ? "bg-[var(--surface-border)] text-[var(--text-primary)] shadow-inner"
          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
      }`}
    >
      <span className="hidden lg:inline">{label}</span>
      <span className="lg:hidden">{short}</span>
    </button>
  );

  const actionButton = (
    onClick: () => void,
    icon: React.ReactNode,
    label: string,
    colorClass: string,
    labelClass: string,
  ) => (
    <button
      onClick={onClick}
      className={`flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] ${colorClass} text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm`}
    >
      {icon}
      <span className={labelClass}>{label}</span>
    </button>
  );

  return (
    <header className="h-16 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] flex items-center justify-between px-6 z-20 relative shadow-md">
      <div className="flex items-center space-x-2 lg:space-x-4">
        <div className="flex items-center space-x-2">
          <Database className="w-5 h-5 text-[var(--accent-blue)]" />
          <h1 className="font-serif italic font-bold text-[var(--text-primary)] text-xl tracking-wide hidden md:block">
            SchemaForge
          </h1>
        </div>

        {isConnected && (
          <div className="hidden sm:flex items-center space-x-2 border-l border-[var(--surface-border)] pl-2 lg:pl-4">
            <div
              className={`hidden md:block w-2 h-2 rounded-full ${
                connectionConfig ? "bg-[var(--accent-green)] animate-pulse" : "bg-[var(--accent-yellow)]"
              }`}
            />
            <span className="hidden 2xl:inline text-sm font-mono text-[var(--text-muted)] tracking-wider">
              {connectionConfig?.connectionString
                ? "Connected via URI"
                : connectionConfig?.user
                ? `${connectionConfig.user}@${connectionConfig.host}:${connectionConfig.port}/${connectionConfig.database}`
                : "Offline design mode"}
            </span>

            <div className="ml-2 lg:ml-6 flex items-center bg-[var(--bg-primary)] rounded-md border border-[var(--surface-border)] overflow-hidden shadow-sm">
              {viewButton("erd", "ERD Canvas", "ERD")}
              {viewButton("query", "Query Editor", "Query")}
              {viewButton("code", "Code View", "Code")}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center space-x-2">
        {isConnected && (
          <>
            {actionButton(() => setDeployModalOpen(true), <Server className="w-3 h-3" />, "Deploy", "text-[var(--accent-green)]!", "hidden xl:inline")}
            {actionButton(() => setSqlImportOpen(true), <Code2 className="w-3 h-3" />, "Import SQL", "text-[var(--text-primary)]", "hidden xl:inline")}
            {actionButton(() => setTableWizardOpen(true), <Plus className="w-3 h-3" />, "New Table", "text-[var(--text-primary)]", "hidden xl:inline")}
            {actionButton(toggleHistorySidebar, <History className="w-3 h-3" />, "History", "text-[var(--accent-blue)]", "hidden lg:inline")}
            {actionButton(toggleAIPanel, <Sparkles className="w-3 h-3" />, "AI Assistant", "text-[var(--accent-purple)]", "hidden lg:inline")}

            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center space-x-1 bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
            >
              <Settings className="w-3 h-3" />
              <span className="hidden lg:inline">Settings</span>
            </button>

            <button
              onClick={handleDisconnect}
              className="flex items-center space-x-1 bg-transparent hover:bg-[var(--accent-red)]/10 text-[var(--text-muted)] hover:text-[var(--accent-red)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden md:inline">Disconnect</span>
            </button>
          </>
        )}
        {!isConnected && (
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center space-x-1 bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
          >
            <Settings className="w-3 h-3" />
            <span className="hidden lg:inline">Settings</span>
          </button>
        )}
      </div>
    </header>
  );
}
