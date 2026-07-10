const fs = require('fs');
let content = fs.readFileSync('src/components/QueryEditor.tsx', 'utf8');

content = content.replace('import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";', 'import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";\nimport { useAppStore } from "../store/appStore.ts";\nimport { toast } from "sonner";');

content = content.replace('const [results, setResults] = useState<any[]>([]);', 'const { connectionConfig } = useAppStore();\n  const [results, setResults] = useState<any[]>([]);\n  const [error, setError] = useState<string | null>(null);\n  const [queryInfo, setQueryInfo] = useState<{time: number, rowCount: number, command: string} | null>(null);');

const runQueryFunction = `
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
`;

content = content.replace(/const handleRunQuery = \(\) => \{[\s\S]*?\};\n/, runQueryFunction);

content = content.replace(/Results \(\{results.length\} rows, 23ms\)/, '{error ? <span className="text-[var(--accent-red)]">Error: {error}</span> : queryInfo ? `Results (${queryInfo.rowCount} rows, ${queryInfo.time}ms) - ${queryInfo.command}` : `Results (${results.length} rows)`}');

content = content.replace(/No results/, '{error ? "Query failed" : loading ? "Executing query..." : "No results"}');

fs.writeFileSync('src/components/QueryEditor.tsx', content);
