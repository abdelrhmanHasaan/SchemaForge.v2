const fs = require('fs');
let content = fs.readFileSync('src/components/SqlImportModal.tsx', 'utf8');

const newImportCode = `
  const handleImport = async () => {
    if (!connectionConfig) {
      toast.error("You must be connected to a database to import SQL schemas.");
      return;
    }
    
    try {
      // Execute the SQL against the database
      const response = await fetch("/api/db/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: connectionConfig, sql })
      });
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || "Execution failed");
      }
      
      // SQL executed successfully, now re-introspect
      const introRes = await fetch("/api/schema/introspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(connectionConfig)
      });
      const introData = await introRes.json();
      if (!introData.success) {
        throw new Error(introData.error || "Introspection failed");
      }
      
      setTables(introData.schema.tables);
      toast.success("SQL imported and schema updated successfully!");
      setSqlImportOpen(false);
      setSql("");
    } catch(err: any) {
      toast.error("Execution error: " + err.message);
    }
  };
`;

content = content.replace(/const handleImport = \(\) => \{[\s\S]*?if \(!isSqlImportOpen\) return null;/m, newImportCode + '\n  if (!isSqlImportOpen) return null;');
content = content.replace('const { isSqlImportOpen, setSqlImportOpen, setTables, tables } = useAppStore();', 'const { isSqlImportOpen, setSqlImportOpen, setTables, tables, connectionConfig } = useAppStore();');

fs.writeFileSync('src/components/SqlImportModal.tsx', content);
