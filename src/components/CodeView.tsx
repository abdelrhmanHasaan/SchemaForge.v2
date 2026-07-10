import React, { useMemo } from "react";
import { useAppStore } from "../store/appStore.ts";
import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";
import { generateSchemaSql } from "../lib/generateSql.ts";
import Editor from "@monaco-editor/react";

export function CodeView() {
  const { tables } = useAppStore();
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
          fontFamily: "JetBrains Mono, monospace"
        }}
      />
    </div>
  );
}
