import { Pool } from "pg";

export interface PgConnectionConfig {
  host?: string;
  port?: string | number;
  database?: string;
  user?: string;
  password?: string;
  ssl?: string | boolean;
  connectionString?: string;
}

type PoolConfig = Parameters<typeof Pool.prototype.connect> extends never ? never : ConstructorParameters<typeof Pool>[0];

/**
 * Builds a node-postgres pool config supporting both discrete fields
 * (host/port/user/password) and a full connection string.
 */
export function buildPoolConfig(config: PgConnectionConfig): PoolConfig {
  if (config.connectionString) {
    return {
      connectionString: config.connectionString,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 10000,
    };
  }

  return {
    host: config.host || "localhost",
    port: parseInt(String(config.port || "5432"), 10),
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 10000,
  };
}

/**
 * Opens a short-lived pooled client, runs `fn`, and always tears down cleanly.
 */
export async function withClient<T>(
  config: PgConnectionConfig,
  fn: (client: import("pg").PoolClient) => Promise<T>,
): Promise<T> {
  const pool = new Pool(buildPoolConfig(config));
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
    await pool.end();
  }
}
