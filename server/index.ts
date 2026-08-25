import express from "express";
import path from "path";
import cors from "cors";
import { createServer as createViteServer } from "vite";

import { schemaRouter } from "./routes/schemaRoutes.js";
import { dbRouter } from "./routes/dbRoutes.js";
import { aiRouter } from "./routes/aiRoutes.js";

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "25mb" }));

  // API routes
  app.use("/api", schemaRouter);
  app.use("/api", dbRouter);
  app.use("/api", aiRouter);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  if (process.env.NODE_ENV !== "production") {
    // Development — serve the SPA through Vite middleware (HMR enabled)
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production — serve the built client bundle
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SchemaForge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((e) => {
  console.error("Failed to start server", e);
  process.exit(1);
});
