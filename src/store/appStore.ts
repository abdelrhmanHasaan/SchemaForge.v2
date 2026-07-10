import { create } from "zustand";

export interface SchemaTable {
  name: string;
  columns: {
    name: string;
    type: string;
    nullable: boolean;
    default: string;
    maxLength: number;
    isPrimaryKey: boolean;
    isUnique?: boolean;
    isIndex?: boolean;
  }[];
  foreignKeys: {
    constraintName: string;
    columnName: string;
    foreignTableName: string;
    foreignColumnName: string;
    onDelete?: string;
    onUpdate?: string;
  }[];
}

export interface SchemaHistoryItem {
  id: string;
  timestamp: number;
  description: string;
  tables: SchemaTable[];
}

interface AppState {
  isConnected: boolean;
  connectionConfig: any;
  tables: SchemaTable[];
  history: SchemaHistoryItem[];
  isAIPanelOpen: boolean;
  isHistorySidebarOpen: boolean;
  isTableWizardOpen: boolean;
  isSettingsOpen: boolean;
  isSqlImportOpen: boolean;
  isDeployModalOpen: boolean;
  querySql: string;
  isRelationshipModalOpen: boolean;
  selectedRelationship: { sourceTable: string; constraintName: string } | null;
  viewMode: "erd" | "query" | "code";
  aiApiKey: string;
  aiProvider: string;
  aiBaseUrl: string;
  theme: "light" | "dark" | "system";
  
  setConnected: (status: boolean, config: any) => void;
  setTables: (tables: SchemaTable[], description?: string) => void;
  addTable: (table: SchemaTable) => void;
  updateTable: (table: SchemaTable) => void;
  toggleAIPanel: () => void;
  toggleHistorySidebar: () => void;
  pushHistory: (description: string, tablesOverride?: SchemaTable[]) => void;
  revertToHistory: (id: string) => void;
  setTableWizardOpen: (isOpen: boolean) => void;
  setSettingsOpen: (isOpen: boolean) => void;
  setSqlImportOpen: (isOpen: boolean) => void;
  setDeployModalOpen: (isOpen: boolean) => void;
  setQuerySql: (sql: string) => void;
  setRelationshipModalOpen: (isOpen: boolean, relationship?: { sourceTable: string; constraintName: string } | null) => void;
  setViewMode: (mode: "erd" | "query" | "code") => void;
  setAiApiKey: (key: string) => void;
  setAiProvider: (provider: string) => void;
  setAiBaseUrl: (url: string) => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  isConnected: false,
  connectionConfig: (() => {
    try {
      const cached = localStorage.getItem("dbConnectionConfig");
      return cached ? JSON.parse(cached) : null;
    } catch { return null; }
  })(),
  tables: [],
  history: [],
  isAIPanelOpen: false,
  isHistorySidebarOpen: false,
  isTableWizardOpen: false,
  isSettingsOpen: false,
  isSqlImportOpen: false,
  isDeployModalOpen: false,
  querySql: "SELECT version();",
  isRelationshipModalOpen: false,
  selectedRelationship: null,
  viewMode: "erd",
  aiApiKey: localStorage.getItem("aiApiKey") || "",
  aiProvider: localStorage.getItem("aiProvider") || "gemini",
  aiBaseUrl: localStorage.getItem("aiBaseUrl") || "",
  theme: (localStorage.getItem("theme") as "light" | "dark" | "system") || "system",
  
  setConnected: (status, config) => {
    if (config) {
      localStorage.setItem("dbConnectionConfig", JSON.stringify(config));
    } else {
      localStorage.removeItem("dbConnectionConfig");
    }
    set({ isConnected: status, connectionConfig: config });
  },
  setTables: (tables, description = "Update tables") => {
    set((state) => {
      const newHistory = [
        {
          id: Math.random().toString(36).substring(2, 9),
          timestamp: Date.now(),
          description,
          tables: JSON.parse(JSON.stringify(tables)),
        },
        ...state.history,
      ];
      return { tables, history: newHistory };
    });
  },
  addTable: (table) => {
    set((state) => {
      const newTables = [...state.tables, table];
      const newHistory = [
        {
          id: Math.random().toString(36).substring(2, 9),
          timestamp: Date.now(),
          description: `Add table ${table.name}`,
          tables: JSON.parse(JSON.stringify(newTables)),
        },
        ...state.history,
      ];
      return { tables: newTables, history: newHistory };
    });
  },
  updateTable: (table) => {
    set((state) => {
      const newTables = state.tables.map(t => t.name === table.name ? table : t);
      const newHistory = [
        {
          id: Math.random().toString(36).substring(2, 9),
          timestamp: Date.now(),
          description: `Update table ${table.name}`,
          tables: JSON.parse(JSON.stringify(newTables)),
        },
        ...state.history,
      ];
      return { tables: newTables, history: newHistory };
    });
  },
  toggleAIPanel: () => set((state) => ({ isAIPanelOpen: !state.isAIPanelOpen, isHistorySidebarOpen: false })),
  toggleHistorySidebar: () => set((state) => ({ isHistorySidebarOpen: !state.isHistorySidebarOpen, isAIPanelOpen: false })),
  pushHistory: (description, tablesOverride) => {
    set((state) => ({
      history: [
        {
          id: Math.random().toString(36).substring(2, 9),
          timestamp: Date.now(),
          description,
          tables: JSON.parse(JSON.stringify(tablesOverride || state.tables)),
        },
        ...state.history,
      ]
    }));
  },
  revertToHistory: (id) => {
    set((state) => {
      const targetVersion = state.history.find(h => h.id === id);
      if (!targetVersion) return state;
      return {
        tables: JSON.parse(JSON.stringify(targetVersion.tables)),
        history: [
          {
            id: Math.random().toString(36).substring(2, 9),
            timestamp: Date.now(),
            description: `Reverted to ${new Date(targetVersion.timestamp).toLocaleTimeString()}`,
            tables: JSON.parse(JSON.stringify(targetVersion.tables)),
          },
          ...state.history
        ]
      };
    });
  },
  setTableWizardOpen: (isOpen) => set({ isTableWizardOpen: isOpen }),
  setSettingsOpen: (isOpen) => set({ isSettingsOpen: isOpen }),
  setSqlImportOpen: (isOpen) => set({ isSqlImportOpen: isOpen }),
  setDeployModalOpen: (isOpen) => set({ isDeployModalOpen: isOpen }),
  setQuerySql: (sql) => set({ querySql: sql }),
  setRelationshipModalOpen: (isOpen, relationship = null) => set({ isRelationshipModalOpen: isOpen, selectedRelationship: relationship }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setAiApiKey: (key) => {
    localStorage.setItem("aiApiKey", key);
    set({ aiApiKey: key });
  },
  setAiProvider: (provider) => {
    localStorage.setItem("aiProvider", provider);
    set({ aiProvider: provider });
  },
  setAiBaseUrl: (url) => {
    localStorage.setItem("aiBaseUrl", url);
    set({ aiBaseUrl: url });
  },
  setTheme: (theme) => {
    localStorage.setItem("theme", theme);
    set({ theme });
  },
}));
