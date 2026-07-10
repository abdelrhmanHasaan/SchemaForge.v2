import React from "react";
import { useAppStore } from "../store/appStore.ts";
import { Table, Key, Hash, AlignLeft, Calendar } from "lucide-react";

export function Sidebar() {
  const { tables, isConnected } = useAppStore();

  if (!isConnected) return null;

  return (
    <aside className="hidden md:flex w-48 lg:w-64 bg-[var(--bg-secondary)] border-r border-[var(--surface-border)] h-full overflow-y-auto flex-col z-10 relative transition-all">
      <div className="p-4 border-b border-[var(--surface-border)]">
        <h2 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">Public Schema</h2>
      </div>
      
      <div className="flex-1 p-2 space-y-1">
        {tables.map(t => (
          <div key={t.name} className="group">
            <div className="flex items-center space-x-2 px-2 py-1.5 rounded hover:bg-[var(--bg-hover)] cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
              <Table className="w-4 h-4 text-[var(--accent-blue)]" />
              <span className="text-sm font-medium truncate">{t.name}</span>
            </div>
            {/* Simple column listing underneath (could be collapsible) */}
            <div className="pl-6 pr-2 py-1 hidden group-hover:block space-y-1">
              {t.columns.slice(0, 5).map(col => (
                <div key={col.name} className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
                  <div className="flex items-center space-x-1 truncate">
                    {col.isPrimaryKey ? <Key className="w-3 h-3 text-[var(--accent-yellow)] flex-shrink-0" /> : <AlignLeft className="w-3 h-3 opacity-50 flex-shrink-0" />}
                    <span className="truncate">{col.name}</span>
                  </div>
                  <span className="opacity-50">{col.type}</span>
                </div>
              ))}
              {t.columns.length > 5 && (
                <div className="text-[10px] text-[var(--text-muted)] italic pl-4">+{t.columns.length - 5} more columns</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
