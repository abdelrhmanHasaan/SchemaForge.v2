import type { SchemaTable } from "../../types/schema";

/** Quotes an identifier for safe use in generated DDL. */
const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

/**
 * Generates a complete, **idempotent** PostgreSQL DDL script from the
 * visual schema. Safe to run repeatedly against the same database:
 *  - tables / indexes use `IF NOT EXISTS`
 *  - FK constraints are guarded by a catalog check so redeploys never fail
 *    with "constraint already exists".
 */
export function generateSchemaSql(tables: SchemaTable[]): string {
  const parts: string[] = [];

  /* ---------- Tables + inline indexes ---------- */
  tables.forEach((table) => {
    const colDefs = table.columns.map((col) => {
      let def = `  ${q(col.name)} ${col.type}`;
      if (!col.nullable) def += " NOT NULL";
      if (col.default) def += ` DEFAULT ${col.default}`;
      if (col.isUnique && !col.isPrimaryKey) def += " UNIQUE";
      return def;
    });

    const pkCols = table.columns.filter((c) => c.isPrimaryKey).map((c) => q(c.name));
    // Inline composite PK when there is one, otherwise per-column PRIMARY KEY
    let tableSql: string;
    if (pkCols.length === 1) {
      const colDefIdx = table.columns.findIndex((c) => c.isPrimaryKey);
      colDefs[colDefIdx] += " PRIMARY KEY";
      tableSql = `CREATE TABLE IF NOT EXISTS ${q(table.name)} (\n${colDefs.join(",\n")}\n);`;
    } else if (pkCols.length > 1) {
      tableSql = `CREATE TABLE IF NOT EXISTS ${q(table.name)} (\n${colDefs.join(",\n")},\n  PRIMARY KEY (${pkCols.join(", ")})\n);`;
    } else {
      tableSql = `CREATE TABLE IF NOT EXISTS ${q(table.name)} (\n${colDefs.join(",\n")}\n);`;
    }
    parts.push(`${tableSql}\n`);

    table.columns
      .filter((c) => c.isIndex && !c.isPrimaryKey)
      .forEach((c) => {
        parts.push(
          `CREATE INDEX IF NOT EXISTS ${q(`idx_${table.name}_${c.name}`)} ON ${q(table.name)} (${q(c.name)});\n`,
        );
      });
  });

  /* ---------- Foreign keys (guarded, after all tables exist) ---------- */
  tables.forEach((table) => {
    table.foreignKeys.forEach((fk) => {
      const actions: string[] = [];
      if (fk.onDelete && fk.onDelete !== "NO ACTION") actions.push(`ON DELETE ${fk.onDelete}`);
      if (fk.onUpdate && fk.onUpdate !== "NO ACTION") actions.push(`ON UPDATE ${fk.onUpdate}`);

      parts.push(
        [
          `DO $$ BEGIN`,
          `  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${fk.constraintName}') THEN`,
          `    ALTER TABLE ${q(table.name)}`,
          `      ADD CONSTRAINT ${q(fk.constraintName)}`,
          `      FOREIGN KEY (${q(fk.columnName)})`,
          `      REFERENCES ${q(fk.foreignTableName)} (${q(fk.foreignColumnName)})`,
          actions.length ? `      ${actions.join(" ")}` : "",
          `    ;`,
          `  END IF;`,
          `END $$;\n`,
        ]
          .filter(Boolean)
          .join("\n"),
      );
    });
  });

  return parts.join("\n");
}
