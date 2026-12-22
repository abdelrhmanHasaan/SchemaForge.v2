import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  MarkerType,
  MiniMap,
  Node,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";
import { useAppStore } from "../../store/appStore";
import { useResolvedTheme } from "../../hooks/useResolvedTheme";
import type { SchemaTable } from "../../types/schema";
import { TableNode } from "./TableNode";

const nodeTypes = { tableNode: TableNode };

/** Builds ERD nodes, reusing previously dragged positions where available. */
function buildNodes(tables: SchemaTable[], positions: Map<string, { x: number; y: number }>): Node[] {
  return tables.map((t, idx) => ({
    id: t.name,
    type: "tableNode",
    position:
      positions.get(t.name) ?? { x: 100 + (idx % 3) * 350, y: 100 + Math.floor(idx / 3) * 350 },
    data: t as any,
  }));
}

function buildEdges(tables: SchemaTable[]): Edge[] {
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
        label: `${fk.columnName} → ${fk.foreignColumnName}${
          fk.onDelete && fk.onDelete !== "NO ACTION" ? ` [DEL: ${fk.onDelete}]` : ""
        }`,
        labelStyle: { fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" },
        labelBgStyle: { fill: "var(--bg-primary)", color: "white", fillOpacity: 0.9 },
        markerEnd: { type: MarkerType.ArrowClosed, width: 15, height: 15, color: "var(--accent-blue)" },
        style: { strokeWidth: 2, stroke: "var(--accent-blue)", cursor: "pointer" },
      });
    });
  });
  return edges;
}

function ERDInner() {
  const tables = useAppStore((s) => s.tables);
  const setTables = useAppStore((s) => s.setTables);
  const setRelationshipModalOpen = useAppStore((s) => s.setRelationshipModalOpen);
  const resolvedTheme = useResolvedTheme();

  // Preserves user-dragged node positions across schema updates
  const positionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const initialNodes = useMemo(() => buildNodes(tables, positionsRef.current), [tables]);
  const initialEdges = useMemo(() => buildEdges(tables), [tables]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Sync flow state when the schema changes (AI actions, introspection, wizard)
  // while keeping any positions the user has dragged.
  useEffect(() => {
    nodes.forEach((n) => positionsRef.current.set(n.id, n.position));
    setNodes(buildNodes(tables, positionsRef.current));
    setEdges(buildEdges(tables));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables]);

  /* ---------- Relationship creation by dragging handle → handle ---------- */
  const onConnect = useCallback(
    (params: any) => {
      const { source, sourceHandle, target, targetHandle } = params;
      if (!source || !sourceHandle || !target || !targetHandle) return;

      const sourceColName = sourceHandle.replace("s-", "");
      const targetColName = targetHandle.replace("t-", "");

      const newTables = [...tables];
      const sourceIdx = newTables.findIndex((t) => t.name === source);
      const targetIdx = newTables.findIndex((t) => t.name === target);
      if (sourceIdx < 0 || targetIdx < 0) return;

      const sourceCol = newTables[sourceIdx].columns.find((c) => c.name === sourceColName);
      const targetCol = newTables[targetIdx].columns.find((c) => c.name === targetColName);
      if (!sourceCol || !targetCol) return;

      // PK → PK creates a Many-to-Many junction table
      if (sourceCol.isPrimaryKey && targetCol.isPrimaryKey) {
        const junctionName = `${source}_${target}_junction`;
        if (newTables.some((t) => t.name === junctionName)) {
          toast.info(`Junction table "${junctionName}" already exists`);
          return;
        }
        newTables.push({
          name: junctionName,
          columns: [
            { name: `${source}_id`, type: sourceCol.type, nullable: false, default: "", maxLength: 0, isPrimaryKey: true },
            { name: `${target}_id`, type: targetCol.type, nullable: false, default: "", maxLength: 0, isPrimaryKey: true },
          ],
          foreignKeys: [
            { constraintName: `fk_junc_${source}`, columnName: `${source}_id`, foreignTableName: source, foreignColumnName: sourceColName },
            { constraintName: `fk_junc_${target}`, columnName: `${target}_id`, foreignTableName: target, foreignColumnName: targetColName },
          ],
        });
        toast.success(`Created Many-to-Many junction table: ${junctionName}`);
        setTables(newTables, `Created junction ${junctionName}`);
        return;
      }

      // Otherwise a FK relationship. The non-PK side receives the key.
      let receivingIdx = sourceIdx;
      let receivingCol = sourceColName;
      let refTable = target;
      let refCol = targetColName;

      if (sourceCol.isPrimaryKey && !targetCol.isPrimaryKey) {
        receivingIdx = targetIdx;
        receivingCol = targetColName;
        refTable = source;
        refCol = sourceColName;
      }

      const receiving = newTables[receivingIdx];
      const constraintName = `fk_${receiving.name}_${receivingCol}_${refTable}`;

      if (receiving.foreignKeys.some((fk) => fk.constraintName === constraintName)) {
        toast.info("This relationship already exists");
        return;
      }

      newTables[receivingIdx] = {
        ...receiving,
        foreignKeys: [
          ...receiving.foreignKeys,
          {
            constraintName,
            columnName: receivingCol,
            foreignTableName: refTable,
            foreignColumnName: refCol,
          },
        ],
      };
      toast.success(`Relationship created: ${receiving.name}.${receivingCol} → ${refTable}.${refCol}`);
      setTables(newTables, `Related ${receiving.name} → ${refTable}`);
    },
    [tables, setTables],
  );

  /** Clicking an edge opens the relationship editor modal. */
  const onEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      setRelationshipModalOpen(true, { sourceTable: String(edge.source), constraintName: edge.id });
    },
    [setRelationshipModalOpen],
  );

  /**
   * Deleting an edge (select it → Delete key) removes the corresponding
   * foreign key from the draft schema instead of only hiding the line.
   */
  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      const constraintNames = new Set(deleted.map((e) => e.id));
      const newTables = tables.map((t) => ({
        ...t,
        foreignKeys: t.foreignKeys.filter((fk) => !constraintNames.has(fk.constraintName)),
      }));
      const removed = tables.reduce(
        (acc, t) =>
          acc + t.foreignKeys.filter((fk) => constraintNames.has(fk.constraintName)).length,
        0,
      );
      if (removed > 0) {
        setTables(newTables, `Deleted ${removed} relationship(s)`);
        toast.success(`Removed ${removed} relationship${removed > 1 ? "s" : ""}`);
      }
    },
    [tables, setTables],
  );

  return (
    <div className="w-full h-full bg-[var(--bg-primary)]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onEdgeClick={onEdgeClick}
        onEdgesDelete={onEdgesDelete}
        nodeTypes={nodeTypes}
        fitView
        deleteKeyCode={["Delete", "Backspace"]}
        className="validationflow"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={2} color="var(--surface-border)" />
        <Controls className="bg-[var(--bg-elevated)]! border-[var(--surface-border)]! text-[var(--text-primary)]!" />
        <ERDEvents nodes={nodes} />
        <MiniMap
          nodeColor="var(--text-muted)"
          maskColor={
            resolvedTheme === "light" ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.5)"
          }
          className="bg-[var(--bg-elevated)]! border-[var(--surface-border)]!"
          zoomable
          pannable
        />
      </ReactFlow>
    </div>
  );
}

/** Listens to AI navigation events and drives the viewport. */
function ERDEvents({ nodes }: { nodes: any[] }) {
  const { fitView, zoomTo, setCenter } = useReactFlow();

  useEffect(() => {
    const handleZoom = (e: any) => zoomTo(Number(e.detail) || 1);
    const handleCenter = () => fitView({ duration: 600 });
    const handleSelect = (e: any) => {
      const node = nodes.find((n) => n.id === e.detail);
      if (node) setCenter(node.position.x + 140, node.position.y, { zoom: 1.5, duration: 800 });
    };

    window.addEventListener("sf_zoom_canvas", handleZoom);
    window.addEventListener("sf_center_canvas", handleCenter);
    window.addEventListener("sf_select_node", handleSelect);

    return () => {
      window.removeEventListener("sf_zoom_canvas", handleZoom);
      window.removeEventListener("sf_center_canvas", handleCenter);
      window.removeEventListener("sf_select_node", handleSelect);
    };
  }, [fitView, zoomTo, setCenter, nodes]);

  return null;
}

export function ERDCanvas() {
  return (
    <ReactFlowProvider>
      <ERDInner />
    </ReactFlowProvider>
  );
}
