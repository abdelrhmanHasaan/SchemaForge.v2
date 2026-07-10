import type { SchemaTable } from "../store/appStore";

export function generateSchemaSql(tables: SchemaTable[]): string {
  let sql = "";

  tables.forEach(table => {
    sql += `CREATE TABLE IF NOT EXISTS "${table.name}" (\n`;
    const colDefs = table.columns.map(col => {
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
    table.columns.forEach(col => {
      if (col.isIndex) {
        sql += `CREATE INDEX IF NOT EXISTS "idx_${table.name}_${col.name}" ON "${table.name}" ("${col.name}");\n`;
      }
    });

    if (table.columns.some(c => c.isIndex)) {
      sql += "\n";
    }
  });

  // Foreign keys as ALTER TABLE statements (after all tables exist)
  tables.forEach(table => {
    table.foreignKeys.forEach(fk => {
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
