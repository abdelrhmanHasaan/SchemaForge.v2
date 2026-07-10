const fs = require('fs');
let content = fs.readFileSync('src/components/QueryEditor.tsx', 'utf8');

if (!content.includes('import { format } from "sql-formatter";')) {
  content = content.replace('import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";', 'import { useResolvedTheme } from "../hooks/useResolvedTheme.ts";\nimport { format } from "sql-formatter";');
  
  const oldFormatCode = `
  const handleFormat = () => {
    if (editorRef) {
      editorRef.getAction('editor.action.formatDocument').run();
    }
  };
`;
  const newFormatCode = `
  const handleFormat = () => {
    try {
      const formatted = format(sql, { language: 'postgresql' });
      setSql(formatted);
      toast.success("SQL formatted successfully");
    } catch(err: any) {
      toast.error("Format error: " + err.message);
    }
  };
`;

  content = content.replace(oldFormatCode, newFormatCode);
  fs.writeFileSync('src/components/QueryEditor.tsx', content);
}
