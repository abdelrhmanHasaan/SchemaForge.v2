/** Core schema domain types shared across stores, libs and components. */

export interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  default: string;
  maxLength: number;
  isPrimaryKey: boolean;
  isUnique?: boolean;
  isIndex?: boolean;
}

export interface SchemaForeignKey {
  constraintName: string;
  columnName: string;
  foreignTableName: string;
  foreignColumnName: string;
  onDelete?: string;
  onUpdate?: string;
}

export interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
  foreignKeys: SchemaForeignKey[];
}

export interface SchemaHistoryItem {
  id: string;
  timestamp: number;
  description: string;
  tables: SchemaTable[];
}

export type ViewMode = "erd" | "query" | "code";
export type Theme = "light" | "dark" | "system";

export interface ConnectionConfig {
  host?: string;
  port?: string;
  database?: string;
  user?: string;
  password?: string;
  ssl?: string | boolean;
  connectionString?: string;
}

export interface IntrospectResult {
  success: boolean;
  error?: string;
  schema?: {
    database?: string;
    tables: SchemaTable[];
  };
}
