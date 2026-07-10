const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

if (!content.includes('import { introspectDbSchema }')) {
  content = content.replace(
    'import { CodeView } from "./components/CodeView.tsx";',
    'import { CodeView } from "./components/CodeView.tsx";\nimport { introspectDbSchema } from "./lib/api.ts";\nimport { toast } from "sonner";'
  );
}

const effectHook = `
  useEffect(() => {
    const handleRefresh = async () => {
      if (isConnected && connectionConfig) {
        toast.info("Refreshing schema...");
        try {
          const result = await introspectDbSchema(connectionConfig);
          if (result.success) {
            setTables(result.tables, "AI Refreshed Schema");
            toast.success("Schema refreshed successfully");
          } else {
            toast.error("Failed to refresh schema");
          }
        } catch (e) {
          toast.error("Error refreshing schema");
        }
      } else {
        toast.info("Mock refresh (no DB connected)");
      }
    };
    
    window.addEventListener('ai_refresh_erd', handleRefresh);
    return () => {
      window.removeEventListener('ai_refresh_erd', handleRefresh);
    };
  }, [isConnected, connectionConfig, setTables]);
`;

if (!content.includes('window.addEventListener(\'ai_refresh_erd\'')) {
  content = content.replace(
    '  useEffect(() => {',
    effectHook + '\n  useEffect(() => {'
  );
}

fs.writeFileSync('src/App.tsx', content);
