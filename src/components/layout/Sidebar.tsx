import { Icon } from "../ui/Icon";

import { useAppStore } from "../../store/appStore";

/** Left rail listing all draft tables and a preview of their columns. */
export function Sidebar() {
  const tables = useAppStore((s) => s.tables);
  const isConnected = useAppStore((s) => s.isConnected);

  if (!isConnected) return null;

  return (
    <aside className="hidden md:flex w-48 lg:w-64 bg-[var(--bg-secondary)] border-r border-[var(--surface-border)] h-full overflow-y-auto flex-col z-10 relative transition-all">
      <div className="p-4 border-b border-[var(--surface-border)]">
        <h2 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
          Public Schema
        </h2>
      </div>

      <div className="flex-1 p-2 space-y-1">
        {tables.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] italic px-2 py-4">
            No tables yet. Create one or ask the AI assistant.
          </p>
        )}
        {tables.map((t) => (
          <div key={t.name} className="group">
            <div
              onClick={() =>
                window.dispatchEvent(new CustomEvent("sf_select_node", { detail: t.name }))
              }
              className="flex items-center space-x-2 px-2 py-1.5 rounded hover:bg-[var(--bg-hover)] cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              title={`Focus ${t.name} on canvas`}
            >
              <Icon name="table" size={16} className="text-[var(--accent-blue)]" />
              <span className="text-sm font-medium truncate">{t.name}</span>
            </div>
            <div className="pl-6 pr-2 py-1 hidden group-hover:block space-y-1">
              {t.columns.slice(0, 5).map((col) => (
                <div key={col.name} className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
                  <div className="flex items-center space-x-1 truncate">
                    {col.isPrimaryKey && (
                      <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-yellow)]/15 text-[var(--accent-yellow)] leading-none">
                        PK
                      </span>
                    )}
                    <span className="truncate">{col.name}</span>
                  </div>
                  <span className="opacity-50">{col.type}</span>
                </div>
              ))}
              {t.columns.length > 5 && (
                <div className="text-[10px] text-[var(--text-muted)] italic pl-4">
                  +{t.columns.length - 5} more columns
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
