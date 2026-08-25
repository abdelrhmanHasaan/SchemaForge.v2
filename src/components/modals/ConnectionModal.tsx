import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Database, Loader2, Zap } from "lucide-react";

import { introspectDbSchema, testDbConnection } from "../../lib/api";
import { useAppStore } from "../../store/appStore";
import type { ConnectionConfig } from "../../types/schema";

export function ConnectionModal() {
  const setConnected = useAppStore((s) => s.setConnected);
  const setTables = useAppStore((s) => s.setTables);
  const cachedConfig = useAppStore((s) => s.connectionConfig);

  const cachedType = cachedConfig?.connectionString ? "string" : "standard";
  const [connectionType, setConnectionType] = useState<"standard" | "string">(cachedType);
  const [config, setConfig] = useState({
    host: cachedConfig?.host || "localhost",
    port: cachedConfig?.port || "5432",
    database: cachedConfig?.database || "",
    user: cachedConfig?.user || "postgres",
    password: cachedConfig?.password || "",
    connectionString: cachedConfig?.connectionString || "",
  });
  const [loading, setLoading] = useState(false);

  const connectAndIntrospect = async (payload: ConnectionConfig, label?: string) => {
    setLoading(true);
    try {
      const testResult = await testDbConnection(payload);
      if (!testResult.success) {
        toast.error(`${label || "Connection"} failed: ` + testResult.error);
        return;
      }

      toast.success(`Connected to PostgreSQL ${testResult.version?.split(" ")[1]}`);

      const schemaResult = await introspectDbSchema(payload);
      if (schemaResult.success && schemaResult.schema) {
        setTables(schemaResult.schema.tables, "Initial introspection");
        setConnected(true, payload);
        toast.success(`Introspected ${schemaResult.schema.tables.length} tables.`);
      } else {
        toast.error("Schema introspection failed: " + schemaResult.error);
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickConnectLocalhost = () => {
    const payload: ConnectionConfig = {
      host: "localhost",
      port: "5432",
      database: config.database || "postgres",
      user: config.user || "postgres",
      password: config.password,
    };
    // Pre-fill the form so the user sees what was used
    setConfig((c) => ({ ...c, ...payload }));
    setConnectionType("standard");
    void connectAndIntrospect(payload, "Quick connect");
  };

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: ConnectionConfig =
      connectionType === "string"
        ? { connectionString: config.connectionString }
        : {
            host: config.host,
            port: config.port,
            database: config.database,
            user: config.user,
            password: config.password,
          };
    void connectAndIntrospect(payload);
  };

  const inputClass =
    "w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)]";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
    >
      <div className="glass-panel w-full max-w-md p-6 rounded-xl shadow-2xl border-[var(--surface-border)]">
        <div className="flex items-center space-x-3 mb-6">
          <Database className="w-6 h-6 text-[var(--accent-blue)]" />
          <h2 className="text-xl font-bold font-sans text-[var(--text-primary)] tracking-tight">
            Connect to PostgreSQL
          </h2>
        </div>

        {/* Tabs */}
        <div className="flex space-x-4 mb-4 border-b border-[var(--surface-border)]">
          {(["standard", "string"] as const).map((type) => (
            <button
              key={type}
              type="button"
              className={`pb-2 px-1 text-sm font-medium transition-colors ${
                connectionType === type
                  ? "text-[var(--accent-blue)] border-b-2 border-[var(--accent-blue)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)] border-b-2 border-transparent"
              }`}
              onClick={() => setConnectionType(type)}
            >
              {type === "standard" ? "Standard" : "Connection String"}
            </button>
          ))}
        </div>

        <form onSubmit={handleConnect} className="space-y-4">
          {connectionType === "standard" ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Host</label>
                  <input type="text" value={config.host} onChange={(e) => setConfig({ ...config, host: e.target.value })} className={inputClass} required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Port</label>
                  <input type="text" value={config.port} onChange={(e) => setConfig({ ...config, port: e.target.value })} className={inputClass} required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Database</label>
                <input type="text" value={config.database} onChange={(e) => setConfig({ ...config, database: e.target.value })} className={inputClass} required />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">User</label>
                  <input type="text" value={config.user} onChange={(e) => setConfig({ ...config, user: e.target.value })} className={inputClass} required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Password</label>
                  <input type="password" value={config.password} onChange={(e) => setConfig({ ...config, password: e.target.value })} className={inputClass} />
                </div>
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Connection String</label>
              <textarea
                value={config.connectionString}
                onChange={(e) => setConfig({ ...config, connectionString: e.target.value })}
                placeholder="postgresql://user:password@host:port/database?sslmode=require"
                className={`${inputClass} h-24 resize-none`}
                required
              />
            </div>
          )}

          <div className="pt-4 space-y-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleQuickConnectLocalhost}
              className="w-full flex items-center justify-center space-x-2 bg-[var(--accent-green)]/10 hover:bg-[var(--accent-green)]/20 border border-[var(--accent-green)]/30 text-[var(--accent-green)] font-semibold py-2.5 px-4 rounded transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>Quick Start — Connect to localhost</span>
            </button>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white font-medium py-2 px-4 rounded transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Connect & Introspect"}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setTables([]);
                setConnected(true, null);
                toast.info("Offline design mode — design freely, deploy later");
              }}
              className="w-full flex items-center justify-center bg-transparent hover:bg-[var(--bg-hover)] text-[var(--text-muted)] text-sm font-medium py-1.5 px-4 rounded transition-colors disabled:opacity-50"
            >
              Start offline (no database)
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}
