import React from "react";
import { useAppStore } from "../store/appStore.ts";
import { Database, Plus, Search, Sparkles, LogOut, Code2, Server, Settings, History } from "lucide-react";
import { toast } from "sonner";

export function Header() {
  const { isConnected, connectionConfig, toggleAIPanel, toggleHistorySidebar, setConnected, setTables, setTableWizardOpen, viewMode, setViewMode, setSqlImportOpen, setDeployModalOpen, setSettingsOpen } = useAppStore();

  const handleDisconnect = () => {
    setConnected(false, null);
    setTables([]);
    toast("Disconnected from database");
  };

  return (
    <header className="h-16 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] flex items-center justify-between px-6 z-20 relative shadow-md">
      <div className="flex items-center space-x-2 lg:space-x-4">
        <div className="flex items-center space-x-2">
          <Database className="w-5 h-5 text-[var(--accent-blue)]" />
          <h1 className="font-serif italic font-bold text-[var(--text-primary)] text-xl tracking-wide hidden md:block">SchemaForge</h1>
        </div>
        
        {isConnected && (
          <div className="flex items-center space-x-2 hidden sm:flex border-l border-[var(--surface-border)] pl-2 lg:pl-4">
            <div className="hidden md:block w-2 h-2 rounded-full bg-[var(--accent-green)] animate-pulse" />
            <span className="hidden 2xl:inline text-sm font-mono text-[var(--text-muted)] tracking-wider">
              {connectionConfig?.connectionString 
                ? "Connected via URI"
                : connectionConfig?.user 
                  ? `${connectionConfig.user}@${connectionConfig.host}:${connectionConfig.port}/${connectionConfig.database}`
                  : "Connected (Offline)"
              }
            </span>
            
            <div className="ml-2 lg:ml-6 flex items-center bg-[var(--bg-primary)] rounded-md border border-[var(--surface-border)] overflow-hidden shadow-sm">
              <button 
                onClick={() => setViewMode("erd")}
                className={`px-4 py-1.5 text-xs font-mono uppercase tracking-wider transition-all duration-200 ${viewMode === "erd" ? "bg-[var(--surface-border)] text-[var(--text-primary)] shadow-inner" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"}`}
              >
                <span className="hidden lg:inline">ERD Canvas</span><span className="lg:hidden">ERD</span>
              </button>
              <button 
                onClick={() => setViewMode("query")}
                className={`px-4 py-1.5 text-xs font-mono uppercase tracking-wider border-l border-[var(--surface-border)] transition-all duration-200 ${viewMode === "query" ? "bg-[var(--surface-border)] text-[var(--text-primary)] shadow-inner" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"}`}
              >
                <span className="hidden lg:inline">Query Editor</span><span className="lg:hidden">Query</span>
              </button>
              <button 
                onClick={() => setViewMode("code")}
                className={`px-4 py-1.5 text-xs font-mono uppercase tracking-wider border-l border-[var(--surface-border)] transition-all duration-200 ${viewMode === "code" ? "bg-[var(--surface-border)] text-[var(--text-primary)] shadow-inner" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"}`}
              >
                <span className="hidden lg:inline">Code View</span><span className="lg:hidden">Code</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center space-x-2">
        {isConnected && (
          <>
            <div className="relative mr-2 hidden xl:block">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input 
                type="text" 
                placeholder="Search tables..." 
                className="bg-[var(--bg-primary)] border border-[var(--surface-border)] font-mono rounded-sm px-3 py-1.5 pl-9 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors w-32 md:w-56 shadow-inner"
              />
            </div>
            
            <button 
              onClick={() => setDeployModalOpen(true)}
              className="flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--accent-green)]/20 border border-[var(--surface-border)] text-[var(--accent-green)] text-xs font-mono uppercase tracking-wider font-bold py-1.5 px-3 rounded-sm transition-all shadow-sm"
            >
              <Server className="w-3 h-3" />
              <span className="hidden xl:inline">Deploy</span>
            </button>
            
            <button 
              onClick={() => setSqlImportOpen(true)}
              className="flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm"
            >
              <Code2 className="w-3 h-3" />
              <span className="hidden xl:inline">Import SQL</span>
            </button>

            <button 
              onClick={() => setTableWizardOpen(true)}
              className="flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] text-[var(--text-primary)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm"
            >
              <Plus className="w-3 h-3" />
              <span className="hidden xl:inline">New Table</span>
            </button>
            
            <button 
              onClick={toggleHistorySidebar}
              className="flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] text-[var(--accent-blue)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm"
            >
              <History className="w-3 h-3" />
              <span className="hidden lg:inline">History</span>
            </button>
            
            <button 
              onClick={toggleAIPanel}
              className="flex items-center space-x-1 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] text-[var(--accent-purple)] text-xs font-mono uppercase tracking-wider py-1.5 px-3 rounded-sm transition-all shadow-sm"
            >
              <Sparkles className="w-3 h-3" />
              <span className="hidden lg:inline">AI Assistant</span>
            </button>
            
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
