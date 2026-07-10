const fs = require('fs');
let content = fs.readFileSync('src/components/ERDCanvas.tsx', 'utf8');

if (!content.includes('import { useReactFlow')) {
  content = content.replace(
    '  BackgroundVariant\n} from "@xyflow/react";',
    '  BackgroundVariant,\n  useReactFlow\n} from "@xyflow/react";'
  );
}

const erdevents = `
function ERDEvents({ nodes }: { nodes: any[] }) {
  const { fitView, zoomTo, setCenter } = useReactFlow();

  React.useEffect(() => {
    const handleZoom = (e: any) => zoomTo(e.detail);
    const handleCenter = () => fitView();
    const handleSelect = (e: any) => {
      const node = nodes.find((n: any) => n.id === e.detail);
      if (node) {
        setCenter(node.position.x, node.position.y, { zoom: 1.5, duration: 800 });
      }
    };
    
    window.addEventListener('ai_zoom_canvas', handleZoom);
    window.addEventListener('ai_center_canvas', handleCenter);
    window.addEventListener('ai_select_node', handleSelect);
    
    return () => {
      window.removeEventListener('ai_zoom_canvas', handleZoom);
      window.removeEventListener('ai_center_canvas', handleCenter);
      window.removeEventListener('ai_select_node', handleSelect);
    };
  }, [fitView, zoomTo, setCenter, nodes]);

  return null;
}
`;

content = content.replace('export function ERDCanvas() {', erdevents + '\nexport function ERDCanvas() {');

content = content.replace(
  '        <MiniMap ',
  '        <ERDEvents nodes={nodes} />\n        <MiniMap '
);

fs.writeFileSync('src/components/ERDCanvas.tsx', content);
