import React, { useState, useEffect } from "react";
import { Play, Save, AlignLeft } from "lucide-react";
import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";
import { format } from "sql-formatter";
import { useAppStore } from "../store/appStore.ts";
import { toast } from "sonner";
import Editor from "@monaco-editor/react";

export function QueryEditor() {
  const resolvedTheme = useResolvedTheme();
    
  const { connectionConfig, querySql: sql, setQuerySql: setSql } = useAppStore();
  const [results, setResults] = useState<any[]>([]);
  const [editorRef, setEditorRef] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [queryInfo, setQueryInfo] = useState<{time: number, rowCount: number, command: string} | null>(null);
  const [loading, setLoading] = useState(false);

  
  
  
  useEffect(() => {
    const handleExecute = (e: any) => {
      if (e.detail && typeof e.detail === 'string') {
        setSql(e.detail);
      }
      setTimeout(handleRunQuery, 100);
    };
    
    const handleFocus = () => {
      if (editorRef) {
        editorRef.focus();
      }
    };

    window.addEventListener('ai_execute_sql', handleExecute);
    window.addEventListener('ai_focus_editor', handleFocus);
    
    return () => {
      window.removeEventListener('ai_execute_sql', handleExecute);
      window.removeEventListener('ai_focus_editor', handleFocus);
    };
  }, [sql, editorRef, connectionConfig]);

  const handleFormat = () => {
    try {
      const formatted = format(sql, { language: 'postgresql' });
      setSql(formatted);
      toast.success("SQL formatted successfully");
    } catch(err: any) {
      toast.error("Format error: " + err.message);
    }
  };

  const handleRunQuery = async () => {
    if (!sql.trim()) return;
    setLoading(true);
    setError(null);
    setQueryInfo(null);
    try {
      const response = await fetch("/api/db/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: connectionConfig, sql })
      });
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || "Query failed");
      }
      setResults(data.rows || []);
      setQueryInfo({ time: data.time || 0, rowCount: data.rowCount || 0, command: data.command || "" });
      toast.success("Query executed successfully");
    } catch(err: any) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[var(--bg-primary)]">
      <div className="flex-1 border-b border-[var(--surface-border)] relative">
        <Editor
          height="100%"
          defaultLanguage="pgsql"
          theme={resolvedTheme === "light" ? "vs-light" : "vs-dark"}
          value={sql}
          onChange={(value) => setSql(value || "")}
          onMount={(editor) => setEditorRef(editor)}
          options={{
            minimap: { enabled: false },
            padding: { top: 16 },
            fontSize: 14,
            fontFamily: "JetBrains Mono, monospace"
          }}
        />
        
        <div className="absolute bottom-4 right-4 flex space-x-2">
          <button onClick={handleFormat} className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors">
            <AlignLeft className="w-3 h-3" />
            <span>Format SQL</span>
          </button>
          <button className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors">
            <Save className="w-3 h-3" />
            <span>Save Query</span>
          </button>
          <button 
            onClick={handleRunQuery}
            className="flex items-center space-x-1 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors"
          >
            <Play className="w-3 h-3" />
            <span>Run (Ctrl+Enter)</span>
          </button>
        </div>
      </div>
      
      <div className="h-64 bg-[var(--bg-secondary)] overflow-y-auto">
        <div className="sticky top-0 bg-[var(--bg-elevated)] border-b border-[var(--surface-border)] px-4 py-2 flex items-center justify-between">
          <span className="text-xs font-mono text-[var(--text-muted)]">
            {error ? <span className="text-[var(--accent-red)]">Error: {error}</span> : queryInfo ? `Results (${queryInfo.rowCount} rows, ${queryInfo.time}ms) - ${queryInfo.command}` : `Results (${results.length} rows)`}
          </span>
        </div>
        
        {results.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--bg-secondary)] border-b border-[var(--surface-border)] text-[var(--text-muted)] text-xs">
              <tr>
                {Object.keys(results[0]).map((key) => (
                  <th key={key} className="px-4 py-2 font-medium">{key}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--surface-border)]">
              {results.map((row, i) => (
                <tr key={i} className="hover:bg-[var(--bg-hover)]">
                  {Object.values(row).map((val: any, j) => (
                    <td key={j} className="px-4 py-2 text-[var(--text-primary)] font-mono text-xs">{val}</td>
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
