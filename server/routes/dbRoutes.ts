import { Router } from "express";
import { withClient } from "../utils/pgPool.js";
import type { PgConnectionConfig } from "../utils/pgPool.js";

export const dbRouter = Router();

/**
 * Executes an arbitrary SQL statement against the connected database and
 * returns rows + execution metadata. Handles single and multi-statement
 * results.
 */
dbRouter.post("/db/query", async (req, res) => {
  const { config, sql } = req.body as { config: PgConnectionConfig; sql: string };

  if (!config || !sql?.trim()) {
    return res.status(400).json({ success: false, error: "Missing connection config or SQL" });
  }

  try {
    const payload = await withClient(config, async (client) => {
      const start = Date.now();
      const result = await client.query(sql);
      const time = Date.now() - start;

      // node-postgres returns an array when multiple statements are sent
      const last = Array.isArray(result) ? result[result.length - 1] : result;
      return {
        rows: last.rows ?? [],
        command: last.command ?? "",
        rowCount: last.rowCount ?? 0,
        time,
      };
    });

    res.json({ success: true, ...payload });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});
