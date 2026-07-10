import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "../store/appStore.ts";
import { X, Link, Trash2 } from "lucide-react";
import { toast } from "sonner";

export function RelationshipModal() {
  const { isRelationshipModalOpen, setRelationshipModalOpen, selectedRelationship, tables, setTables } = useAppStore();
  const [localFk, setLocalFk] = useState<any>(null);

  useEffect(() => {
    if (isRelationshipModalOpen && selectedRelationship) {
      const sourceTable = tables.find((t) => t.name === selectedRelationship.sourceTable);
      if (sourceTable) {
        const fk = sourceTable.foreignKeys.find((f) => f.constraintName === selectedRelationship.constraintName);
        if (fk) {
          setLocalFk({ ...fk });
        }
      }
    }
  }, [isRelationshipModalOpen, selectedRelationship, tables]);

  if (!isRelationshipModalOpen || !selectedRelationship || !localFk) return null;

  const handleSave = () => {
    const newTables = [...tables];
    const sourceTableIdx = newTables.findIndex((t) => t.name === selectedRelationship.sourceTable);
    if (sourceTableIdx > -1) {
      const table = newTables[sourceTableIdx];
      const fkIdx = table.foreignKeys.findIndex((f) => f.constraintName === selectedRelationship.constraintName);
      if (fkIdx > -1) {
        // Also check if they changed the column names or foreign table etc.
        // Actually, we should probably just allow editing onDelete and onUpdate
        table.foreignKeys[fkIdx] = { ...localFk };
        setTables(newTables);
        toast.success("Relationship updated successfully");
        setRelationshipModalOpen(false);
      }
    }
  };

  const handleDelete = () => {
    const newTables = [...tables];
    const sourceTableIdx = newTables.findIndex((t) => t.name === selectedRelationship.sourceTable);
    if (sourceTableIdx > -1) {
      const table = newTables[sourceTableIdx];
      table.foreignKeys = table.foreignKeys.filter((f) => f.constraintName !== selectedRelationship.constraintName);
      setTables(newTables);
      toast.success("Relationship deleted successfully");
      setRelationshipModalOpen(false);
    }
  };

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
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">Source Table (Child)</label>
              <div className="bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] cursor-not-allowed opacity-70">
                {selectedRelationship.sourceTable}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">Target Table (Parent)</label>
              <div className="bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] cursor-not-allowed opacity-70">
                {localFk.foreignTableName}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-muted)]">Source Column</label>
                <div className="bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] cursor-not-allowed opacity-70">
                  {localFk.columnName}
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-muted)]">Target Column</label>
                <div className="bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] cursor-not-allowed opacity-70">
                  {localFk.foreignColumnName}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--surface-border)]">
              <label className="text-xs font-medium text-[var(--text-muted)]">ON DELETE Action</label>
              <select
                value={localFk.onDelete || "NO ACTION"}
                onChange={(e) => setLocalFk({ ...localFk, onDelete: e.target.value })}
                className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)]"
              >
                <option value="NO ACTION">NO ACTION</option>
                <option value="RESTRICT">RESTRICT</option>
                <option value="CASCADE">CASCADE</option>
                <option value="SET NULL">SET NULL</option>
                <option value="SET DEFAULT">SET DEFAULT</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-muted)]">ON UPDATE Action</label>
              <select
                value={localFk.onUpdate || "NO ACTION"}
                onChange={(e) => setLocalFk({ ...localFk, onUpdate: e.target.value })}
                className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)]"
              >
                <option value="NO ACTION">NO ACTION</option>
                <option value="RESTRICT">RESTRICT</option>
                <option value="CASCADE">CASCADE</option>
                <option value="SET NULL">SET NULL</option>
                <option value="SET DEFAULT">SET DEFAULT</option>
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
                className="px-4 py-1.5 text-xs font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-[var(--text-primary)] rounded transition-colors"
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
