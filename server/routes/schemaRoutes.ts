import { Router } from "express";
import { testConnection, introspectSchema } from "../db/introspect.js";
import { withClient, type PgConnectionConfig } from "../utils/pgPool.js";

export const schemaRouter = Router();

/** Test a PostgreSQL connection without touching any data. */
schemaRouter.post("/connections/test", async (req, res) => {
  try {
    const result = await testConnection(req.body as PgConnectionConfig);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/** Introspect the live database into the ERD table shape. */
schemaRouter.post("/schema/introspect", async (req, res) => {
  try {
    const schema = await introspectSchema(req.body as PgConnectionConfig);
    res.json({ success: true, schema });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * Deploy SQL inside a single transaction — all statements succeed or
 * everything is rolled back.
 */
schemaRouter.post("/schema/deploy", async (req, res) => {
  const { config, sql } = req.body as { config: PgConnectionConfig; sql: string };

  if (!config || !sql?.trim()) {
    return res.status(400).json({ success: false, error: "Missing connection config or SQL" });
  }

  try {
    await withClient(config, async (client) => {
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    });
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});
