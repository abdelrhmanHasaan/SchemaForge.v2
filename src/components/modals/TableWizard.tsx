import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Link2, Plus, Trash2, X } from "lucide-react";

import { useAppStore } from "../../store/appStore";
import type { SchemaForeignKey } from "../../types/schema";
import { TypeSelector } from "../ui/TypeSelector";

interface DraftColumn {
  name: string;
  type: string;
  pk: boolean;
  nn: boolean;
  uq: boolean;
  ix: boolean;
  default: string;
}

const DEFAULT_COLUMN: DraftColumn = {
  name: "",
  type: "varchar(255)",
  pk: false,
  nn: false,
  uq: false,
  ix: false,
  default: "",
};

const ID_COLUMN: DraftColumn = {
  name: "id",
  type: "uuid",
  pk: true,
  nn: true,
  uq: true,
  ix: false,
  default: "gen_random_uuid()",
};

export function TableWizard() {
  const isTableWizardOpen = useAppStore((s) => s.isTableWizardOpen);
  const addTable = useAppStore((s) => s.addTable);
  const setTableWizardOpen = useAppStore((s) => s.setTableWizardOpen);
  const existingTables = useAppStore((s) => s.tables);

  const [tableName, setTableName] = useState("");
  const [columns, setColumns] = useState<DraftColumn[]>([ID_COLUMN]);
  const [foreignKeys, setForeignKeys] = useState<SchemaForeignKey[]>([]);

  if (!isTableWizardOpen) return null;

  const handleAddColumn = () => setColumns([...columns, { ...DEFAULT_COLUMN }]);
  const handleRemoveColumn = (index: number) => setColumns(columns.filter((_, i) => i !== index));
  const handleColumnChange = (index: number, field: keyof DraftColumn, value: any) =>
    setColumns(columns.map((c, i) => (i === index ? { ...c, [field]: value } : c)));

  const handleAddFk = () =>
    setForeignKeys([
      ...foreignKeys,
      {
        constraintName: "",
        columnName: "",
        foreignTableName: "",
        foreignColumnName: "",
        onDelete: "NO ACTION",
        onUpdate: "NO ACTION",
      },
    ]);

  const handleRemoveFk = (index: number) => setForeignKeys(foreignKeys.filter((_, i) => i !== index));

  /**
   * A foreign key column must have exactly the type of the column it
   * references, otherwise PostgreSQL rejects the constraint at deploy time
   * ("Key columns ... are of incompatible types"). The wizard knows both
   * sides, so it keeps them in sync instead of letting the user ship DDL
   * that can never apply.
   */
  const syncSourceColumnType = (fk: SchemaForeignKey) => {
    if (!fk.columnName || !fk.foreignTableName || !fk.foreignColumnName) return;
    const target = existingTables
      .find((t) => t.name === fk.foreignTableName)
      ?.columns.find((c) => c.name === fk.foreignColumnName);
    if (!target) return;

    setColumns((cols) => {
      const source = cols.find((c) => c.name === fk.columnName);
      if (!source || source.type === target.type) return cols;
      toast.info(`Set ${fk.columnName} to ${target.type} to match ${fk.foreignTableName}.${fk.foreignColumnName}`);
      return cols.map((c) => (c.name === fk.columnName ? { ...c, type: target.type } : c));
    });
  };

  const handleFkChange = (index: number, field: keyof SchemaForeignKey, value: string) => {
    const next = { ...foreignKeys[index], [field]: value };
    if (field === "foreignTableName") next.foreignColumnName = "";

    setForeignKeys(foreignKeys.map((fk, i) => (i === index ? next : fk)));
    syncSourceColumnType(next);
  };

  const handleSave = () => {
    if (!tableName.trim()) return toast.error("Table name is required");
    if (!/^[a-z_][a-z0-9_]*$/i.test(tableName.trim()))
      return toast.error("Table name must be a valid identifier");
    if (columns.length === 0) return toast.error("At least one column is required");
    if (columns.some((c) => !c.name.trim())) return toast.error("All columns must have a name");
    if (!columns.some((c) => c.pk)) return toast.error("Define a primary key column");

    addTable({
      name: tableName.trim(),
      columns: columns.map((c) => ({
        name: c.name.trim(),
        type: c.type,
        nullable: !c.nn,
        default: c.default,
        maxLength: 0,
        isPrimaryKey: c.pk,
        isUnique: c.uq,
        isIndex: c.ix,
      })),
      foreignKeys: foreignKeys
        .filter((fk) => fk.columnName && fk.foreignTableName && fk.foreignColumnName)
        .map((fk) => ({
          ...fk,
          constraintName:
            fk.constraintName || `fk_${tableName}_${fk.columnName}_${fk.foreignTableName}`,
        })),
    });

    toast.success(`Table ${tableName} added to draft!`);
    setTableWizardOpen(false);
    setTableName("");
    setColumns([{ ...ID_COLUMN }]);
    setForeignKeys([]);
  };

  const inputClass =
    "w-full bg-[var(--bg-secondary)] border border-[var(--surface-border)] rounded px-2 py-1.5 text-xs text-[var(--text-primary)] font-mono focus:outline-none focus:border-[var(--accent-blue)]";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      >
        <div className="glass-panel w-full max-w-4xl p-0 flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] max-h-[80vh]">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-[var(--bg-elevated)] rounded-t-xl">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Create New Table</h2>
            <button
              onClick={() => setTableWizardOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 flex-1 overflow-y-auto space-y-6">
            {/* Name */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Table Name</label>
              <input
                type="text"
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="e.g. orders"
                className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)]"
              />
            </div>

            {/* Columns */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-medium text-[var(--text-muted)]">Columns</label>
                <button
                  onClick={handleAddColumn}
                  className="flex items-center space-x-1 text-xs text-[var(--accent-blue)] hover:text-[var(--accent-blue-hover)]"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Column</span>
                </button>
              </div>

              <div className="border border-[var(--surface-border)] rounded-lg overflow-visible bg-[var(--bg-primary)]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--bg-secondary)] border-b border-[var(--surface-border)] text-[var(--text-muted)] text-xs">
                    <tr>
                      <th className="px-3 py-2 font-medium w-8">#</th>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium w-32">Type</th>
                      <th className="px-3 py-2 font-medium w-10 text-center" title="Primary Key">PK</th>
                      <th className="px-3 py-2 font-medium w-10 text-center" title="Not Null">NN</th>
                      <th className="px-3 py-2 font-medium w-10 text-center" title="Unique">UQ</th>
                      <th className="px-3 py-2 font-medium w-10 text-center" title="Index">IX</th>
                      <th className="px-3 py-2 font-medium">Default</th>
                      <th className="px-3 py-2 font-medium w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--surface-border)]">
                    {columns.map((col, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-3 py-2 text-center text-[var(--text-muted)]">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={col.name}
                            onChange={(e) => handleColumnChange(idx, "name", e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-[var(--text-primary)] font-mono text-sm focus:ring-1 focus:ring-[var(--accent-blue)] rounded px-1"
                            placeholder="column_name"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <TypeSelector value={col.type} onChange={(val) => handleColumnChange(idx, "type", val)} />
                        </td>
                        {(["pk", "nn", "uq", "ix"] as const).map((flag) => (
                          <td key={flag} className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={col[flag]}
                              onChange={(e) => handleColumnChange(idx, flag, e.target.checked)}
                              className="accent-[var(--accent-blue)] cursor-pointer"
                            />
                          </td>
                        ))}
                        <td className="px-3 py-2">
                          <select
                            value={col.default}
                            onChange={(e) => handleColumnChange(idx, "default", e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-[var(--text-muted)] font-mono text-xs focus:ring-1 focus:ring-[var(--accent-blue)] rounded px-1 appearance-none cursor-pointer hover:text-[var(--text-primary)]"
                            title="Common default values"
                          >
                            <option value="">None (NULL)</option>
                            <optgroup label="UUID">
                              <option value="gen_random_uuid()">gen_random_uuid()</option>
                            </optgroup>
                            <optgroup label="Date & Time">
                              <option value="now()">now()</option>
                              <option value="CURRENT_TIMESTAMP">CURRENT_TIMESTAMP</option>
                              <option value="CURRENT_DATE">CURRENT_DATE</option>
                              <option value="CURRENT_TIME">CURRENT_TIME</option>
                            </optgroup>
                            <optgroup label="Boolean">
                              <option value="false">false</option>
                              <option value="true">true</option>
                            </optgroup>
                            <optgroup label="Numeric">
                              <option value="0">0</option>
                            </optgroup>
                            <optgroup label="Strings">
                              <option value="''">'' (Empty String)</option>
                            </optgroup>
                          </select>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            onClick={() => handleRemoveColumn(idx)}
                            className="text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Foreign Keys */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
                  <label className="block text-xs font-medium text-[var(--text-muted)]">Foreign Keys</label>
                </div>
                <button
                  onClick={handleAddFk}
                  className="flex items-center space-x-1 text-xs text-[var(--accent-blue)] hover:text-[var(--accent-blue-hover)]"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add FK</span>
                </button>
              </div>

              {foreignKeys.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)] italic bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-lg p-3 text-center">
                  No foreign keys defined. Click "Add FK" to reference another table.
                </div>
              ) : (
                <div className="space-y-2">
                  {foreignKeys.map((fk, idx) => {
                    const targetTable = existingTables.find((t) => t.name === fk.foreignTableName);
                    return (
                      <div key={idx} className="bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                            FK #{idx + 1}
                          </span>
                          <button
                            onClick={() => handleRemoveFk(idx)}
                            className="text-[var(--text-muted)] hover:text-[var(--accent-red)] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-[var(--text-muted)] mb-0.5 block">Source Column</label>
                            <select value={fk.columnName} onChange={(e) => handleFkChange(idx, "columnName", e.target.value)} className={inputClass}>
                              <option value="">Select column</option>
                              {columns.filter((c) => c.name.trim()).map((c) => (
                                <option key={c.name} value={c.name}>{c.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-[var(--text-muted)] mb-0.5 block">Target Table</label>
                            <select value={fk.foreignTableName} onChange={(e) => handleFkChange(idx, "foreignTableName", e.target.value)} className={inputClass}>
                              <option value="">Select table</option>
                              {existingTables.map((t) => (
                                <option key={t.name} value={t.name}>{t.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-[var(--text-muted)] mb-0.5 block">Target Column</label>
                            <select
                              value={fk.foreignColumnName}
                              onChange={(e) => handleFkChange(idx, "foreignColumnName", e.target.value)}
                              className={inputClass}
                              disabled={!fk.foreignTableName}
                            >
                              <option value="">Select column</option>
                              {targetTable?.columns.map((c) => (
                                <option key={c.name} value={c.name}>{c.name} ({c.type})</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-[var(--text-muted)] mb-0.5 block">ON DELETE</label>
                            <select value={fk.onDelete} onChange={(e) => handleFkChange(idx, "onDelete", e.target.value)} className={`${inputClass} font-sans!`}>
                              <option value="NO ACTION">NO ACTION</option>
                              <option value="RESTRICT">RESTRICT</option>
                              <option value="CASCADE">CASCADE</option>
                              <option value="SET NULL">SET NULL</option>
                              <option value="SET DEFAULT">SET DEFAULT</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-[var(--text-muted)] mb-0.5 block">ON UPDATE</label>
                            <select value={fk.onUpdate} onChange={(e) => handleFkChange(idx, "onUpdate", e.target.value)} className={`${inputClass} font-sans!`}>
                              <option value="NO ACTION">NO ACTION</option>
                              <option value="RESTRICT">RESTRICT</option>
                              <option value="CASCADE">CASCADE</option>
                              <option value="SET NULL">SET NULL</option>
                              <option value="SET DEFAULT">SET DEFAULT</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-secondary)] flex justify-end space-x-3 rounded-b-xl">
            <button
              onClick={() => setTableWizardOpen(false)}
              className="px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white rounded transition-colors"
            >
              Create Table
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
