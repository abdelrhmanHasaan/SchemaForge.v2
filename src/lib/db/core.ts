import pg from "pg";

export async function testConnection(config: any) {
  const { host, port, database, user, password, ssl, connectionString } = config;
  
  const poolConfig = connectionString 
    ? { connectionString, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 5000 }
    : {
        host: host || "localhost",
        port: parseInt(port || "5432", 10),
        database,
        user,
        password,
        ssl: ssl && ssl !== "disable" ? { rejectUnauthorized: false } : undefined,
        connectionTimeoutMillis: 5000,
      };

  const pool = new pg.Pool(poolConfig);

  try {
    const client = await pool.connect();
    const result = await client.query("SELECT version()");
    client.release();
    return { success: true, version: result.rows[0].version };
  } finally {
    await pool.end();
  }
}

export async function introspectSchema(config: any) {
  const { host, port, database, user, password, ssl, connectionString } = config;
  
  const poolConfig = connectionString 
    ? { connectionString, ssl: { rejectUnauthorized: false } }
    : {
        host: host || "localhost",
        port: parseInt(port || "5432", 10),
        database,
        user,
        password,
        ssl: ssl && ssl !== "disable" ? { rejectUnauthorized: false } : undefined,
      };

  const pool = new pg.Pool(poolConfig);

  const client = await pool.connect();
  try {
    const tablesQuery = `
      SELECT table_name, table_schema
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `;
    const tablesResult = await client.query(tablesQuery);
    
    const tables = await Promise.all(
      tablesResult.rows.map(async (row: any) => {
        const columnsQuery = `
          SELECT column_name, data_type, is_nullable, column_default, character_maximum_length
          FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1
          ORDER BY ordinal_position;
        `;
        const columnsResult = await client.query(columnsQuery, [row.table_name]);

        const pkQuery = `
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu 
            ON tc.constraint_name = kcu.constraint_name
          WHERE tc.table_schema = 'public' 
            AND tc.table_name = $1 
            AND tc.constraint_type = 'PRIMARY KEY';
        `;
        const pkResult = await client.query(pkQuery, [row.table_name]);
        const primaryKeys = pkResult.rows.map((r: any) => r.column_name);

        const fkQuery = `
          SELECT
            tc.constraint_name, kcu.column_name, ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name, rc.update_rule, rc.delete_rule
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu 
            ON tc.constraint_name = kcu.constraint_name
          JOIN information_schema.constraint_column_usage ccu 
            ON tc.constraint_name = ccu.constraint_name
          LEFT JOIN information_schema.referential_constraints rc 
            ON tc.constraint_name = rc.constraint_name
          WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'FOREIGN KEY';
        `;
        const fkResult = await client.query(fkQuery, [row.table_name]);

        // Unique constraints
        const uqQuery = `
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu 
            ON tc.constraint_name = kcu.constraint_name
          WHERE tc.table_schema = 'public' 
            AND tc.table_name = $1 
            AND tc.constraint_type = 'UNIQUE';
        `;
        const uqResult = await client.query(uqQuery, [row.table_name]);
        const uniqueColumns = uqResult.rows.map((r: any) => r.column_name);

        // Indexes (non-PK, non-unique)
        const ixQuery = `
          SELECT a.attname AS column_name
          FROM pg_index i
          JOIN pg_class c ON c.oid = i.indrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(i.indkey)
          WHERE n.nspname = 'public'
            AND c.relname = $1
            AND NOT i.indisprimary
            AND NOT i.indisunique;
        `;
        const ixResult = await client.query(ixQuery, [row.table_name]);
        const indexedColumns = ixResult.rows.map((r: any) => r.column_name);

        return {
          name: row.table_name,
          columns: columnsResult.rows.map((c: any) => ({
            name: c.column_name,
            type: c.data_type,
            nullable: c.is_nullable === "YES",
            default: c.column_default,
            maxLength: c.character_maximum_length,
            isPrimaryKey: primaryKeys.includes(c.column_name),
            isUnique: uniqueColumns.includes(c.column_name),
            isIndex: indexedColumns.includes(c.column_name)
          })),
          foreignKeys: fkResult.rows.map((f: any) => ({
            constraintName: f.constraint_name,
            columnName: f.column_name,
            foreignTableName: f.foreign_table_name,
            foreignColumnName: f.foreign_column_name,
            onUpdate: f.update_rule,
            onDelete: f.delete_rule
          }))
        };
      })
    );

    return {
      database,
      tables,
    };
  } finally {
    client.release();
    await pool.end();
  }
}
