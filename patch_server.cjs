const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const queryEndpoint = `
  app.post("/api/db/query", async (req, res) => {
    const { config, sql } = req.body;
    let pool = null;
    try {
      const poolConfig = config.connectionString 
        ? { connectionString: config.connectionString, ssl: { rejectUnauthorized: false } }
        : {
            host: config.host || "localhost",
            port: parseInt(config.port || "5432", 10),
            database: config.database,
            user: config.user,
            password: config.password,
            ssl: config.ssl && config.ssl !== "disable" ? { rejectUnauthorized: false } : undefined,
            connectionTimeoutMillis: 10000,
          };
      pool = new Pool(poolConfig);
      const client = await pool.connect();
      try {
        const start = Date.now();
        const result = await client.query(sql);
        const time = Date.now() - start;
        
        let processedResults = [];
        let command = "";
        let rowCount = 0;
        
        if (Array.isArray(result)) {
           // Handle multiple statements
           const last = result[result.length - 1];
           processedResults = last.rows || [];
           command = last.command || "";
           rowCount = last.rowCount || 0;
        } else {
           processedResults = result.rows || [];
           command = result.command || "";
           rowCount = result.rowCount || 0;
        }
        
        res.json({ success: true, rows: processedResults, command, rowCount, time });
      } finally {
        client.release();
      }
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    } finally {
      if (pool) await pool.end();
    }
  });
`;

content = content.replace('app.post("/api/schema/deploy", async (req, res) => {', queryEndpoint + '\n  app.post("/api/schema/deploy", async (req, res) => {');

fs.writeFileSync('server.ts', content);
