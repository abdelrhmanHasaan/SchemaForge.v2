import { useMemo } from "react";
import Editor from "@monaco-editor/react";

import { useAppStore } from "../../store/appStore";
import { useResolvedTheme } from "../../hooks/useResolvedTheme";
import { generateSchemaSql } from "../../lib/sql/generateSql";

/** Read-only live DDL preview of the draft schema. */
export function CodeView() {
  const tables = useAppStore((s) => s.tables);
  const resolvedTheme = useResolvedTheme();
  const sql = useMemo(() => generateSchemaSql(tables), [tables]);

  return (
    <div className="w-full h-full bg-[var(--bg-primary)] pt-4">
      <Editor
        height="100%"
        defaultLanguage="pgsql"
        theme={resolvedTheme === "light" ? "vs-light" : "vs-dark"}
        value={sql}
        options={{
          readOnly: true,
          minimap: { enabled: false },
          padding: { top: 16 },
          fontSize: 14,
          fontFamily: "JetBrains Mono, monospace",
        }}
      />
    </div>
  );
}


