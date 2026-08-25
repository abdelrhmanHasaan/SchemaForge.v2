import { withClient, type PgConnectionConfig } from "../utils/pgPool.js";

/** Verifies connectivity and returns the PostgreSQL version string. */
export async function testConnection(config: PgConnectionConfig) {
  const version = await withClient(config, async (client) => {
    const result = await client.query("SELECT version()");
    return result.rows[0].version as string;
  });
  return { success: true, version };
}

interface IntrospectedTable {
  name: string;
  columns: {
    name: string;
    type: string;
    nullable: boolean;
    default: string | null;
    maxLength: number | null;
    isPrimaryKey: boolean;
    isUnique: boolean;
    isIndex: boolean;
  }[];
  foreignKeys: {
    constraintName: string;
    columnName: string;
    foreignTableName: string;
    foreignColumnName: string;
    onUpdate: string | null;
    onDelete: string | null;
  }[];
}

/**
 * Introspects all user tables in the `public` schema — columns, PKs, FKs,
 * unique constraints and plain indexes — into the ERD shape used by the app.
 */
export async function introspectSchema(config: PgConnectionConfig): Promise<{ database?: string; tables: IntrospectedTable[] }> {
  return withClient(config, async (client) => {
    const tablesResult = await client.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );

    const tables: IntrospectedTable[] = await Promise.all(
      tablesResult.rows.map(async ({ table_name }) => {
        const columnsResult = await client.query(
          `SELECT column_name, data_type, is_nullable, column_default, character_maximum_length
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1
           ORDER BY ordinal_position`,
          [table_name],
        );

        const pkResult = await client.query(
          `SELECT kcu.column_name
           FROM information_schema.table_constraints tc
           JOIN information_schema.key_column_usage kcu
             ON tc.constraint_name = kcu.constraint_name AND tc.constraint_schema = kcu.constraint_schema
           WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'PRIMARY KEY'`,
          [table_name],
        );
        const primaryKeys = pkResult.rows.map((r) => r.column_name);

        const fkResult = await client.query(
          `SELECT DISTINCT
             tc.constraint_name,
             kcu.column_name,
             ccu.table_name  AS foreign_table_name,
             ccu.column_name AS foreign_column_name,
             rc.update_rule,
             rc.delete_rule
           FROM information_schema.table_constraints tc
           JOIN information_schema.key_column_usage kcu
             ON tc.constraint_name = kcu.constraint_name AND tc.constraint_schema = kcu.constraint_schema
           JOIN information_schema.constraint_column_usage ccu
             ON tc.constraint_name = ccu.constraint_name AND tc.constraint_schema = ccu.constraint_schema
           LEFT JOIN information_schema.referential_constraints rc
             ON tc.constraint_name = rc.constraint_name AND tc.constraint_schema = rc.constraint_schema
           WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'FOREIGN KEY'
           ORDER BY tc.constraint_name, kcu.column_name`,
          [table_name],
        );

        const uqResult = await client.query(
          `SELECT kcu.column_name
           FROM information_schema.table_constraints tc
           JOIN information_schema.key_column_usage kcu
             ON tc.constraint_name = kcu.constraint_name AND tc.constraint_schema = kcu.constraint_schema
           WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'UNIQUE'`,
          [table_name],
        );
        const uniqueColumns = uqResult.rows.map((r) => r.column_name);

        const ixResult = await client.query(
          `SELECT a.attname AS column_name
           FROM pg_index i
           JOIN pg_class c ON c.oid = i.indrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(i.indkey)
           WHERE n.nspname = 'public' AND c.relname = $1
             AND NOT i.indisprimary AND NOT i.indisunique`,
          [table_name],
        );
        const indexedColumns = ixResult.rows.map((r) => r.column_name);

        return {
          name: table_name as string,
          columns: columnsResult.rows.map((c: any) => ({
            name: c.column_name,
            type: c.data_type,
            nullable: c.is_nullable === "YES",
            default: c.column_default,
            maxLength: c.character_maximum_length,
            isPrimaryKey: primaryKeys.includes(c.column_name),
            isUnique: uniqueColumns.includes(c.column_name),
            isIndex: indexedColumns.includes(c.column_name),
          })),
          foreignKeys: fkResult.rows.map((f: any) => ({
            constraintName: f.constraint_name,
            columnName: f.column_name,
            foreignTableName: f.foreign_table_name,
            foreignColumnName: f.foreign_column_name,
            onUpdate: f.update_rule,
            onDelete: f.delete_rule,
          })),
        };
      }),
    );

    return { database: config.database, tables };
  });
}
