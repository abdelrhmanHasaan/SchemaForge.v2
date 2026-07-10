import React, { useMemo, useCallback } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  MarkerType,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  useReactFlow
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useAppStore } from "../store/appStore.ts";
import { Key, Trash2, Table, Link2 as LinkIcon } from "lucide-react";
import { toast } from "sonner";

const TableNode = ({ data }: { data: any }) => {
  const { setTables, tables } = useAppStore();

  const handleDelete = () => {
    setTables(useAppStore.getState().tables.filter(t => t.name !== data.name));
  };

  // Determine which columns have FKs from this table
  const fkColumns = new Set((data.foreignKeys || []).map((fk: any) => fk.columnName));

  return (
    <div className="glass-panel text-[var(--text-primary)] min-w-[280px] font-sans text-sm rounded-lg overflow-hidden border-[var(--surface-border)] shadow-xl group">
      <div className="bg-[var(--bg-elevated)] px-4 py-2.5 border-b border-[var(--surface-border)] font-bold flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <Table className="w-4 h-4 text-[var(--accent-blue)]" />
          <span>{data.name}</span>
          <span className="text-[10px] font-normal text-[var(--text-muted)]">({data.columns?.length || 0})</span>
        </div>
        <button 
          onClick={handleDelete}
          className="text-[var(--text-muted)] hover:text-[var(--accent-red)] opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <div className="p-0">
        {(data.columns || []).map((col: any, idx: number) => (
          <div key={col.name} className="flex items-center px-3 py-1.5 border-b border-[var(--surface-border)]/50 hover:bg-[var(--bg-hover)] relative group/col">
            <Handle type="target" position={Position.Left} id={`t-${col.name}`} className="w-2 h-2 !bg-blue-500 opacity-0 group-hover/col:opacity-100" />
            <div className="w-5 flex-shrink-0 flex items-center justify-center">
              {col.isPrimaryKey && <Key className="w-3 h-3 text-[var(--accent-yellow)]" />}
              {!col.isPrimaryKey && fkColumns.has(col.name) && <LinkIcon className="w-3 h-3 text-[var(--accent-blue)]" />}
            </div>
            <div className="flex-1 font-mono text-xs">{col.name}</div>
            <div className="flex items-center space-x-1 mr-1">
              {col.isUnique && !col.isPrimaryKey && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-purple)]/15 text-[var(--accent-purple)] leading-none">UQ</span>
              )}
              {col.isIndex && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-green)]/15 text-[var(--accent-green)] leading-none">IX</span>
              )}
              {!col.nullable && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-red)]/15 text-[var(--accent-red)] leading-none">NN</span>
              )}
            </div>
            <div className="text-[var(--text-muted)] font-mono text-[10px] w-24 text-right">{col.type}</div>
            <Handle type="source" position={Position.Right} id={`s-${col.name}`} className="w-2 h-2 !bg-blue-500 opacity-0 group-hover/col:opacity-100" />
          </div>
        ))}
      </div>
    </div>
  );
};

const nodeTypes = {
  tableNode: TableNode,
};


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

export function ERDCanvas() {
  const { tables } = useAppStore();

  const initialNodes: Node[] = useMemo(() => {
    return tables.map((t, idx) => ({
      id: t.name,
      type: "tableNode",
      position: { x: 100 + (idx % 3) * 350, y: 100 + Math.floor(idx / 3) * 350 },
      data: t as any,
    }));
  }, [tables]);

  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    tables.forEach((t) => {
      t.foreignKeys.forEach((fk) => {
        edges.push({
          id: fk.constraintName,
          source: t.name,
          sourceHandle: `s-${fk.columnName}`,
          target: fk.foreignTableName,
          targetHandle: `t-${fk.foreignColumnName}`,
          type: "smoothstep",
          animated: true,
          label: `${fk.columnName} → ${fk.foreignColumnName}${fk.onDelete && fk.onDelete !== "NO ACTION" ? ` [DEL: ${fk.onDelete}]` : ""}`,
          labelStyle: { fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" },
          labelBgStyle: { fill: "var(--bg-primary)", color: "white", fillOpacity: 0.9 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 15,
            height: 15,
            color: "var(--accent-blue)",
          },
          style: {
            strokeWidth: 2,
            stroke: "var(--accent-blue)",
            cursor: "pointer"
          },
        });
      });
    });
    return edges;
  }, [tables]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const { setTables, setRelationshipModalOpen } = useAppStore();

  const onEdgeClick = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      // The edge source is the source table, and edge id is the constraintName
      setRelationshipModalOpen(true, { sourceTable: edge.source, constraintName: edge.id });
    },
    [setRelationshipModalOpen]
  );

  const onConnect = useCallback((params: any) => {
    const { source, sourceHandle, target, targetHandle } = params;
    if (!source || !sourceHandle || !target || !targetHandle) return;

    const sourceColName = sourceHandle.replace("s-", "");
    const targetColName = targetHandle.replace("t-", "");

    const newTables = [...tables];
    const sourceTableIdx = newTables.findIndex(t => t.name === source);
    const targetTableIdx = newTables.findIndex(t => t.name === target);
    
    if (sourceTableIdx < 0 || targetTableIdx < 0) return;

    const sourceTable = newTables[sourceTableIdx];
    const targetTable = newTables[targetTableIdx];
    
    const sourceCol = sourceTable.columns.find(c => c.name === sourceColName);
    const targetCol = targetTable.columns.find(c => c.name === targetColName);

    if (!sourceCol || !targetCol) return;

    // Infer Relationship Type
    if (sourceCol.isPrimaryKey && targetCol.isPrimaryKey) {
      // Many to Many -> Junction Table
      const junctionName = `${source}_${target}_junction`;
      if (!newTables.find(t => t.name === junctionName)) {
        newTables.push({
          name: junctionName,
          columns: [
            { name: `${source}_id`, type: sourceCol.type, nullable: false, default: "", maxLength: 0, isPrimaryKey: true },
            { name: `${target}_id`, type: targetCol.type, nullable: false, default: "", maxLength: 0, isPrimaryKey: true }
          ],
          foreignKeys: [
            {
              constraintName: `fk_junc_${source}`,
              columnName: `${source}_id`,
              foreignTableName: source,
              foreignColumnName: sourceColName
            },
            {
              constraintName: `fk_junc_${target}`,
              columnName: `${target}_id`,
              foreignTableName: target,
              foreignColumnName: targetColName
            }
          ]
        });
        toast.success(`Created Many-to-Many junction table: ${junctionName}`);
        setTables(newTables);
      }
    } else {
      // One to Many / One to One
      // Determine which table gets the foreign key
      // Usually, the non-PK column receives the FK pointing to the PK column
      let receivingTableIdx = sourceTableIdx;
      let receivingColName = sourceColName;
      let referencedTableName = target;
      let referencedColName = targetColName;

      if (sourceCol.isPrimaryKey && !targetCol.isPrimaryKey) {
        receivingTableIdx = targetTableIdx;
        receivingColName = targetColName;
        referencedTableName = source;
        referencedColName = sourceColName;
      }

      newTables[receivingTableIdx] = {
        ...newTables[receivingTableIdx],
        foreignKeys: [
          ...newTables[receivingTableIdx].foreignKeys,
          {
            constraintName: `fk_${newTables[receivingTableIdx].name}_${receivingColName}_${referencedTableName}`,
            columnName: receivingColName,
            foreignTableName: referencedTableName,
            foreignColumnName: referencedColName
          }
        ]
      };
      
      toast.success(`Created Foreign Key relationship`);
      setTables(newTables);
    }
  }, [tables, setTables]);

  // Update nodes/edges if tables changes after init
  React.useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  return (
    <div className="w-full h-full bg-[var(--bg-primary)]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onEdgeClick={onEdgeClick}
        nodeTypes={nodeTypes}
        fitView
        className="validationflow"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={2} color="var(--surface-border)" />
        <Controls className="!bg-[var(--bg-elevated)] !border-[var(--surface-border)] !text-[var(--text-primary)]" />
        <ERDEvents nodes={nodes} />
        <MiniMap 
          nodeColor="var(--surface-border)" 
          maskColor="rgba(0,0,0,0.5)" 
          className="!bg-[var(--bg-elevated)] !border-[var(--surface-border)]"
          zoomable
          pannable
        />
      </ReactFlow>
    </div>
  );
}
