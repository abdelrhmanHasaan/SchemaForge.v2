import React, { useMemo } from "react";
import { useAppStore } from "../store/appStore.ts";
import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";
import Editor from "@monaco-editor/react";

function generateSchemaSql(tables: any[]) {
  let sql = "";

  tables.forEach(table => {
    sql += `CREATE TABLE "${table.name}" (\n`;
    const colDefs = table.columns.map((col: any) => {
      let def = `  "${col.name}" ${col.type}`;
      if (!col.nullable) def += " NOT NULL";
      if (col.default) def += ` DEFAULT ${col.default}`;
      if (col.isPrimaryKey) def += " PRIMARY KEY";
      if (col.isUnique && !col.isPrimaryKey) def += " UNIQUE";
      return def;
    });
    sql += colDefs.join(",\n");
    sql += "\n);\n\n";

    // Indexes
    table.columns.forEach((col: any) => {
      if (col.isIndex) {
        sql += `CREATE INDEX "idx_${table.name}_${col.name}" ON "${table.name}" ("${col.name}");\n`;
      }
    });

    if (table.columns.some((c: any) => c.isIndex)) {
      sql += "\n";
    }
  });

  // Foreign keys
  tables.forEach(table => {
    table.foreignKeys.forEach((fk: any) => {
      sql += `ALTER TABLE "${table.name}"\n`;
      sql += `  ADD CONSTRAINT "${fk.constraintName}" FOREIGN KEY ("${fk.columnName}")\n`;
      sql += `  REFERENCES "${fk.foreignTableName}" ("${fk.foreignColumnName}")`;
      if (fk.onDelete && fk.onDelete !== "NO ACTION") {
        sql += `\n  ON DELETE ${fk.onDelete}`;
      }
      if (fk.onUpdate && fk.onUpdate !== "NO ACTION") {
        sql += `\n  ON UPDATE ${fk.onUpdate}`;
      }
      sql += `;\n\n`;
    });
  });

  return sql;
}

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
