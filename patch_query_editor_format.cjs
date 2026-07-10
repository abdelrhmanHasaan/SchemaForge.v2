const fs = require('fs');
let content = fs.readFileSync('src/components/QueryEditor.tsx', 'utf8');

if (!content.includes('const [editorRef, setEditorRef] = useState<any>(null);')) {
  content = content.replace('const [results, setResults] = useState<any[]>([]);', 'const [results, setResults] = useState<any[]>([]);\n  const [editorRef, setEditorRef] = useState<any>(null);');
  
  content = content.replace('onChange={(value) => setSql(value || "")}', 'onChange={(value) => setSql(value || "")}\n          onMount={(editor) => setEditorRef(editor)}');
  
  const formatCode = `
  const handleFormat = () => {
    if (editorRef) {
      editorRef.getAction('editor.action.formatDocument').run();
    }
  };
`;
  content = content.replace('const handleRunQuery = async () => {', formatCode + '\n  const handleRunQuery = async () => {');
  
  content = content.replace('<button className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors">', '<button onClick={handleFormat} className="flex items-center space-x-1 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--surface-border)] px-3 py-1.5 rounded text-xs text-[var(--text-primary)] transition-colors">');
  
  fs.writeFileSync('src/components/QueryEditor.tsx', content);
}
