import { Handle, Position } from "@xyflow/react";
import { Icon } from "../ui/Icon";
import { useAppStore } from "../../store/appStore";
import type { SchemaTable } from "../../types/schema";

/** Custom React Flow node that renders one table of the ERD. */
export function TableNode({ data }: { data: SchemaTable & { selected?: boolean } }) {
  const fkColumns = new Set((data.foreignKeys || []).map((fk) => fk.columnName));

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    useAppStore.getState().removeTables([data.name]);
  };

  return (
    <div className="glass-panel text-[var(--text-primary)] min-w-[280px] font-sans text-sm rounded-lg overflow-hidden border-[var(--surface-border)] shadow-xl group">
      <div className="bg-[var(--bg-elevated)] px-4 py-2.5 border-b border-[var(--surface-border)] font-bold flex justify-between items-center">
        <div className="flex items-center space-x-2">
          <Icon name="table" size={16} className="text-[var(--accent-blue)]" />
          <span>{data.name}</span>
          <span className="text-[10px] font-normal text-[var(--text-muted)]">
            ({data.columns?.length || 0})
          </span>
        </div>
        <button
          onClick={handleDelete}
          aria-label={`Drop ${data.name}`}
          className="text-[var(--text-muted)] hover:text-[var(--accent-red)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
          title={`Drop ${data.name}`}
        >
          <Icon name="x" size={16} />
        </button>
      </div>
      <div className="p-0">
        {(data.columns || []).map((col) => (
          <div
            key={col.name}
            className="flex items-center px-3 py-1.5 border-b border-[var(--surface-border)]/50 hover:bg-[var(--bg-hover)] relative group/col"
          >
            {/* Left handle — relationship target */}
            <Handle
              type="target"
              position={Position.Left}
              id={`t-${col.name}`}
              className="w-2 h-2 bg-blue-500! opacity-0 group-hover/col:opacity-100"
            />

            <div className="w-5 flex-shrink-0 flex items-center justify-center">
              {col.isPrimaryKey && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-yellow)]/15 text-[var(--accent-yellow)] leading-none">
                  PK
                </span>
              )}
              {!col.isPrimaryKey && fkColumns.has(col.name) && (
                <Icon name="link" size={12} className="text-[var(--accent-blue)]" />
              )}
            </div>

            <div className="flex-1 font-mono text-xs">{col.name}</div>

            <div className="flex items-center space-x-1 mr-1">
              {col.isUnique && !col.isPrimaryKey && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-purple)]/15 text-[var(--accent-purple)] leading-none">
                  UQ
                </span>
              )}
              {col.isIndex && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-green)]/15 text-[var(--accent-green)] leading-none">
                  IX
                </span>
              )}
              {!col.nullable && (
                <span className="text-[8px] font-bold px-1 py-0.5 rounded bg-[var(--accent-red)]/15 text-[var(--accent-red)] leading-none">
                  NN
                </span>
              )}
            </div>

            <div className="text-[var(--text-muted)] font-mono text-[10px] w-24 text-right">
              {col.type}
            </div>

            {/* Right handle — drag to another column to create a relationship */}
            <Handle
              type="source"
              position={Position.Right}
              id={`s-${col.name}`}
              className="w-2 h-2 bg-blue-500! opacity-0 group-hover/col:opacity-100"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
