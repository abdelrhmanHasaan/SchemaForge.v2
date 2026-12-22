import { useCallback, useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { toast } from "sonner";
import { AlignLeft, Play, Save } from "lucide-react";
import { format } from "sql-formatter";

import { useAppStore } from "../../store/appStore";
import { useResolvedTheme } from "../../hooks/useResolvedTheme";
import { runQuery } from "../../lib/api";
import { AppEvents } from "../../lib/events";

interface QueryResultState {
  rows: any[];
  time?: number;
  rowCount?: number;
  command?: string;
}

export function QueryEditor() {
  const resolvedTheme = useResolvedTheme();
  const connectionConfig = useAppStore((s) => s.connectionConfig);
  const sql = useAppStore((s) => s.querySql);
  const setSql = useAppStore((s) => s.setQuerySql);

  const [results, setResults] = useState<QueryResultState>({ rows: [] });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRunQuery = useCallback(async () => {
    if (!sql.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await runQuery(connectionConfig, sql);
      if (!data.success) throw new Error(data.error || "Query failed");
      setResults({ rows: data.rows || [], time: data.time, rowCount: data.rowCount, command: data.command });
      toast.success("Query executed successfully");
    } catch (err: any) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [sql, connectionConfig]);

  /* External triggers: AI panel / code blocks loading SQL to run */
  useEffect(() => {
    const handleExecute = async (e: any) => {
      const externalSql = typeof e.detail === "string" ? e.detail.trim() : "";
      if (!externalSql) return;

      setLoading(true);
      setError(null);
      try {
        const data = await runQuery(useAppStore.getState().connectionConfig, externalSql);
        if (!data.success) throw new Error(data.error || "Query failed");
        setResults({
          rows: data.rows || [],
          time: data.time,
          rowCount: data.rowCount,
          command: data.command,
        });
        toast.success("SQL executed");
      } catch (err: any) {
        setError(err.message);
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    };

    window.addEventListener(AppEvents.executeSql, handleExecute);
    return () => window.removeEventListener(AppEvents.executeSql, handleExecute);
  }, []);

  /* Ctrl+Enter runs the query */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void handleRunQuery();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleRunQuery]);

  const handleFormat = () => {
    try {
      setSql(format(sql, { language: "postgresql" }));
      toast.success("SQL formatted successfully");
    } catch (err: any) {
      toast.error("Format error: " + err.message);
    }
  };

  const handleSave = () => {
    const blob = new Blob([sql], { type: "text/sql" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "query.sql";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Query downloaded");
  };

  const columns = results.rows.length > 0 ? Object.keys(results.rows[0]) : [];

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)]">
      <div className="flex-1 border-b border-[var(--surface-border)] relative">
        <Editor
          height="100%"
          defaultLanguage="pgsql"
          theme={resolvedTheme === "light" ? "vs-light" : "vs-dark"}
          value={sql}
          onChange={(value) => setSql(value || "")}
          options={{
            minimap: { enabled: false },
            padding: { top: 16 },
            fontSize: 14,
            fontFamily: "JetBrains Mono, monospace",
          }}
        />

        <div className="absolute bottom-4 right-4 flex space-x-2">
          <button
            onClick={handleFormat}
            className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors"
          >
            <AlignLeft className="w-3 h-3" />
            <span>Format</span>
          </button>
          <button
            onClick={handleSave}
            className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors"
          >
            <Save className="w-3 h-3" />
            <span>Save</span>
          </button>
          <button
            onClick={() => void handleRunQuery()}
            disabled={loading}
            className="flex items-center space-x-1 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] px-3 py-1.5 rounded text-xs text-white transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" />
            <span>{loading ? "Running..." : "Run (Ctrl+Enter)"}</span>
          </button>
        </div>
      </div>

      {/* Results */}
      <div className="h-64 bg-[var(--bg-secondary)] overflow-y-auto">
        <div className="sticky top-0 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] px-4 py-2 flex items-center justify-between z-10">
          <span className="text-xs font-mono text-[var(--text-muted)]">
            {error ? (
              <span className="text-[var(--accent-red)]">Error: {error}</span>
            ) : results.time !== undefined ? (
              `Results (${results.rowCount} rows, ${results.time}ms) — ${results.command}`
            ) : (
              `Results (${results.rows.length} rows)`
            )}
          </span>
        </div>

        {columns.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--bg-secondary)] border-b border-[var(--surface-border)] text-[var(--text-muted)] text-xs sticky top-8">
              <tr>
                {columns.map((key) => (
                  <th key={key} className="px-4 py-2 font-medium">
                    {key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--surface-border)]">
              {results.rows.map((row, i) => (
                <tr key={i} className="hover:bg-[var(--bg-hover)]">
                  {Object.values(row).map((val: any, j) => (
                    <td key={j} className="px-4 py-2 text-[var(--text-primary)] font-mono text-xs">
                      {val === null ? <span className="italic opacity-50">NULL</span> : String(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="flex items-center justify-center h-full text-[var(--text-muted)] text-sm">
            {error ? "Query failed" : loading ? "Executing query..." : "No results"}
          </div>
        )}
      </div>
    </div>
  );
}


