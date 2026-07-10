const fs = require('fs');
let content = fs.readFileSync('src/components/QueryEditor.tsx', 'utf8');

if (!content.includes('import React, { useState, useEffect } from "react";')) {
  content = content.replace('import React, { useState } from "react";', 'import React, { useState, useEffect } from "react";');
}

const effectHook = `
  useEffect(() => {
    const handleExecute = (e: any) => {
      if (e.detail && typeof e.detail === 'string') {
        setSql(e.detail);
      }
      setTimeout(handleRunQuery, 100);
    };
    
    const handleFocus = () => {
      if (editorRef) {
        editorRef.focus();
      }
    };

    window.addEventListener('ai_execute_sql', handleExecute);
    window.addEventListener('ai_focus_editor', handleFocus);
    
    return () => {
      window.removeEventListener('ai_execute_sql', handleExecute);
      window.removeEventListener('ai_focus_editor', handleFocus);
    };
  }, [sql, editorRef, connectionConfig]);
`;

content = content.replace('const handleFormat = () => {', effectHook + '\n  const handleFormat = () => {');
fs.writeFileSync('src/components/QueryEditor.tsx', content);
