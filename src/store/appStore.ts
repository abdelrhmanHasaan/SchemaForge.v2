import { create } from "zustand";
import type {
  ConnectionConfig,
  SchemaHistoryItem,
  SchemaTable,
  Theme,
  ViewMode,
} from "../types/schema";

interface AppState {
  isConnected: boolean;
  connectionConfig: ConnectionConfig | null;
  tables: SchemaTable[];
  history: SchemaHistoryItem[];

  // UI state
  isAIPanelOpen: boolean;
  isHistorySidebarOpen: boolean;
  isTableWizardOpen: boolean;
  isSettingsOpen: boolean;
  isSqlImportOpen: boolean;
  isDeployModalOpen: boolean;
  isRelationshipModalOpen: boolean;
  selectedRelationship: { sourceTable: string; constraintName: string } | null;
  viewMode: ViewMode;
  theme: Theme;

  // Query editor draft
  querySql: string;

  setConnected: (status: boolean, config: ConnectionConfig | null) => void;
  setTables: (tables: SchemaTable[], description?: string) => void;
  addTable: (table: SchemaTable) => void;
  updateTable: (table: SchemaTable) => void;
  removeTables: (names: string[]) => void;

  toggleAIPanel: () => void;
  toggleHistorySidebar: () => void;
  pushHistory: (description: string, tablesOverride?: SchemaTable[]) => void;
  revertToHistory: (id: string) => void;

  setTableWizardOpen: (isOpen: boolean) => void;
  setSettingsOpen: (isOpen: boolean) => void;
  setSqlImportOpen: (isOpen: boolean) => void;
  setDeployModalOpen: (isOpen: boolean) => void;
  setRelationshipModalOpen: (
    isOpen: boolean,
    relationship?: { sourceTable: string; constraintName: string } | null,
  ) => void;
  setViewMode: (mode: ViewMode) => void;
  setTheme: (theme: Theme) => void;
  setQuerySql: (sql: string) => void;
}

const HISTORY_LIMIT = 50;

function makeHistoryEntry(description: string, tables: SchemaTable[]): SchemaHistoryItem {
  return {
    id: Math.random().toString(36).substring(2, 9),
    timestamp: Date.now(),
    description,
    tables: JSON.parse(JSON.stringify(tables)),
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  isConnected: false,
  connectionConfig: (() => {
    try {
      const cached = localStorage.getItem("dbConnectionConfig");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  })(),
  tables: [],
  history: [],

  isAIPanelOpen: false,
  isHistorySidebarOpen: false,
  isTableWizardOpen: false,
  isSettingsOpen: false,
  isSqlImportOpen: false,
  isDeployModalOpen: false,
  isRelationshipModalOpen: false,
  selectedRelationship: null,
  viewMode: "erd",
  theme: (localStorage.getItem("theme") as Theme) || "system",
  querySql: "SELECT version();",

  setConnected: (status, config) => {
    if (config) {
      localStorage.setItem("dbConnectionConfig", JSON.stringify(config));
    } else {
      localStorage.removeItem("dbConnectionConfig");
    }
    set({ isConnected: status, connectionConfig: config });
  },

  setTables: (tables, description = "Update tables") =>
    set((state) => ({
      tables,
      history: [makeHistoryEntry(description, tables), ...state.history].slice(0, HISTORY_LIMIT),
    })),

  addTable: (table) =>
    set((state) => {
      const newTables = [...state.tables, table];
      return {
        tables: newTables,
        history: [
          makeHistoryEntry(`Add table ${table.name}`, newTables),
          ...state.history,
        ].slice(0, HISTORY_LIMIT),
      };
    }),

  updateTable: (table) =>
    set((state) => {
      const newTables = state.tables.map((t) => (t.name === table.name ? table : t));
      return {
        tables: newTables,
        history: [
          makeHistoryEntry(`Update table ${table.name}`, newTables),
          ...state.history,
        ].slice(0, HISTORY_LIMIT),
      };
    }),

  removeTables: (names) =>
    set((state) => {
      const nameSet = new Set(names);
      const newTables = state.tables.filter((t) => !nameSet.has(t.name));
      return {
        tables: newTables,
        history: [
          makeHistoryEntry(`Removed ${names.length} table(s)`, newTables),
          ...state.history,
        ].slice(0, HISTORY_LIMIT),
      };
    }),

  toggleAIPanel: () =>
    set((state) => ({ isAIPanelOpen: !state.isAIPanelOpen, isHistorySidebarOpen: false })),
  toggleHistorySidebar: () =>
    set((state) => ({ isHistorySidebarOpen: !state.isHistorySidebarOpen, isAIPanelOpen: false })),

  pushHistory: (description, tablesOverride) =>
    set((state) => ({
      history: [
        makeHistoryEntry(description, tablesOverride || state.tables),
        ...state.history,
      ].slice(0, HISTORY_LIMIT),
    })),

  revertToHistory: (id) =>
    set((state) => {
      const target = state.history.find((h) => h.id === id);
      if (!target) return state;
      return {
        tables: JSON.parse(JSON.stringify(target.tables)),
        history: [
          makeHistoryEntry(
            `Reverted to ${new Date(target.timestamp).toLocaleTimeString()}`,
            target.tables,
          ),
          ...state.history,
        ].slice(0, HISTORY_LIMIT),
      };
    }),

  setTableWizardOpen: (isOpen) => set({ isTableWizardOpen: isOpen }),
  setSettingsOpen: (isOpen) => set({ isSettingsOpen: isOpen }),
  setSqlImportOpen: (isOpen) => set({ isSqlImportOpen: isOpen }),
  setDeployModalOpen: (isOpen) => set({ isDeployModalOpen: isOpen }),
  setQuerySql: (sql) => set({ querySql: sql }),
  setRelationshipModalOpen: (isOpen, relationship = null) =>
    set({ isRelationshipModalOpen: isOpen, selectedRelationship: relationship }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setTheme: (theme) => {
    localStorage.setItem("theme", theme);
    set({ theme });
  },
}));

// Convenience non-hook accessor for use outside React components
export const appStore = {
  get state() {
    return useAppStore.getState();
  },
};
