import { toast } from "sonner";

import { Icon, type IconName } from "../ui/Icon";

import { useAppStore } from "../../store/appStore";

const VIEW_ICONS = { erd: "table", query: "terminal", code: "file-text" } as const;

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

  const viewButton = (mode: "erd" | "query" | "code", label: string, short: string) => {
    const active = viewMode === mode;
    return (
      <button
        onClick={() => setViewMode(mode)}
        aria-pressed={active}
        className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-all duration-200 ${
          mode === "code" ? "border-l border-[var(--surface-border)]" : ""
        } ${
          active
            ? "bg-[var(--surface-border)] text-[var(--text-primary)] shadow-inner"
            : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        <Icon
          name={VIEW_ICONS[mode]}
          size={16}
          className={active ? "text-[var(--accent-blue)]" : ""}
        />
        <span className="hidden lg:inline">{label}</span>
        <span className="lg:hidden">{short}</span>
      </button>
    );
  };

  const actionButton = (
    onClick: () => void,
    icon: IconName,
    label: string,
    labelClass: string,
  ) => (
    <button
      onClick={onClick}
      aria-label={label}
      className="flex items-center space-x-1.5 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm"
    >
      <Icon name={icon} size={16} />
      <span className={labelClass}>{label}</span>
    </button>
  );

  return (
    <header className="h-16 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] flex items-center justify-between px-6 z-20 relative shadow-md">
      <div className="flex items-center space-x-2 lg:space-x-4">
        <div className="flex items-center space-x-2">
          <img src="/icon.svg" alt="" width={20} height={20} className="w-5 h-5" />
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
            {actionButton(() => setDeployModalOpen(true), "play", "Deploy", "hidden xl:inline")}
            {actionButton(() => setSqlImportOpen(true), "terminal", "Import SQL", "hidden xl:inline")}
            {actionButton(() => setTableWizardOpen(true), "plus", "New Table", "hidden xl:inline")}
            {actionButton(toggleHistorySidebar, "clock", "History", "hidden lg:inline")}
            {actionButton(toggleAIPanel, "sparkles", "AI Assistant", "hidden lg:inline")}

            <button
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="flex items-center space-x-1.5 bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
            >
              <Icon name="sliders" size={16} />
              <span className="hidden lg:inline">Settings</span>
            </button>

            <button
              onClick={handleDisconnect}
              aria-label="Disconnect"
              className="flex items-center space-x-1.5 bg-transparent hover:bg-[var(--accent-red)]/10 text-[var(--text-muted)] hover:text-[var(--accent-red)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
            >
              <Icon name="x" size={16} />
              <span className="hidden md:inline">Disconnect</span>
            </button>
          </>
        )}
        {!isConnected && (
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className="flex items-center space-x-1.5 bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-colors"
          >
            <Icon name="sliders" size={16} />
            <span className="hidden lg:inline">Settings</span>
          </button>
        )}
      </div>
    </header>
  );
}
