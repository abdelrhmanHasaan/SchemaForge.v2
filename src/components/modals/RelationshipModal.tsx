import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Link, Trash2, X } from "lucide-react";

import { useAppStore } from "../../store/appStore";
import type { SchemaForeignKey } from "../../types/schema";

/** Edits or deletes a foreign-key relationship created on the canvas. */
export function RelationshipModal() {
  const isRelationshipModalOpen = useAppStore((s) => s.isRelationshipModalOpen);
  const setRelationshipModalOpen = useAppStore((s) => s.setRelationshipModalOpen);
  const selectedRelationship = useAppStore((s) => s.selectedRelationship);
  const tables = useAppStore((s) => s.tables);
  const setTables = useAppStore((s) => s.setTables);

  const [localFk, setLocalFk] = useState<SchemaForeignKey | null>(null);

  useEffect(() => {
    if (isRelationshipModalOpen && selectedRelationship) {
      const sourceTable = tables.find((t) => t.name === selectedRelationship.sourceTable);
      const fk = sourceTable?.foreignKeys.find(
        (f) => f.constraintName === selectedRelationship.constraintName,
      );
      setLocalFk(fk ? { ...fk } : null);
    }
  }, [isRelationshipModalOpen, selectedRelationship, tables]);

  if (!isRelationshipModalOpen || !selectedRelationship || !localFk) return null;

  const handleSave = () => {
    setTables(
      tables.map((t) =>
        t.name === selectedRelationship.sourceTable
          ? {
              ...t,
              foreignKeys: t.foreignKeys.map((f) =>
                f.constraintName === selectedRelationship.constraintName ? localFk : f,
              ),
            }
          : t,
      ),
    );
    toast.success("Relationship updated");
    setRelationshipModalOpen(false);
  };

  const handleDelete = () => {
    setTables(
      tables.map((t) =>
        t.name === selectedRelationship.sourceTable
          ? {
              ...t,
              foreignKeys: t.foreignKeys.filter(
                (f) => f.constraintName !== selectedRelationship.constraintName,
              ),
            }
          : t,
      ),
    );
    toast.success("Relationship deleted");
    setRelationshipModalOpen(false);
  };

  const readonlyField =
    "bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] cursor-not-allowed opacity-70";
  const selectClass =
    "w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)]";

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] shadow-2xl rounded-xl w-full max-w-md overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)] bg-[var(--bg-primary)]">
            <div className="flex items-center space-x-2">
              <Link className="w-5 h-5 text-[var(--accent-blue)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Edit Relationship</h2>
            </div>
            <button
              onClick={() => setRelationshipModalOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-muted)]">Source (Child)</label>
                <div className={readonlyField}>{selectedRelationship.sourceTable}</div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-muted)]">Target (Parent)</label>
                <div className={readonlyField}>{localFk.foreignTableName}</div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-muted)]">Source Column</label>
                <div className={readonlyField}>{localFk.columnName}</div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-muted)]">Target Column</label>
                <div className={readonlyField}>{localFk.foreignColumnName}</div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--surface-border)]">
              <label className="text-xs font-medium text-[var(--text-muted)]">ON DELETE Action</label>
              <select
                value={localFk.onDelete || "NO ACTION"}
                onChange={(e) => setLocalFk({ ...localFk, onDelete: e.target.value })}
                className={selectClass}
              >
                {["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">ON UPDATE Action</label>
              <select
                value={localFk.onUpdate || "NO ACTION"}
                onChange={(e) => setLocalFk({ ...localFk, onUpdate: e.target.value })}
                className={selectClass}
              >
                {["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between p-4 bg-[var(--bg-primary)] border-t border-[var(--surface-border)]">
            <button
              onClick={handleDelete}
              className="flex items-center space-x-1 px-3 py-1.5 text-xs font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red)]/10 rounded transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Relationship</span>
            </button>
            <div className="flex space-x-2">
              <button
                onClick={() => setRelationshipModalOpen(false)}
                className="px-4 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-1.5 text-xs font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white rounded transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
