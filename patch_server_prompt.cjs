const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldPromptStr = "Available Actions:\n1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default }] }\n2. modify_table: { name: string, columns: [...] }\n3. delete_table: { name: string }\n4. execute_sql: { sql: string }\n5. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'\n6. change_view_mode: { mode: string } // 'erd', 'query', 'code'\n7. write_file: { path: string, content: string }";

const newPromptStr = `Available Actions:
1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex }] }
2. modify_table: { name: string, columns: [...] }
3. delete_table: { name: string }
4. execute_sql: { sql: string } // Use this to execute ANY PostgreSQL statement, including CREATE TRIGGER, CREATE FUNCTION, EXPLAIN ANALYZE, CREATE INDEX, ALTER TABLE, etc. It sets the user's query editor to this SQL so they can run it.
5. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'
6. change_view_mode: { mode: string } // 'erd', 'query', 'code'
7. write_file: { path: string, content: string }

CAPABILITY NOTICE - FULL POSTGRESQL SUPPORT:
You are equipped to handle the COMPLETE PostgreSQL feature set. 
- You MUST support and generate any PostgreSQL data type (e.g., UUID, JSONB, tsvector, ENUM, composite types, arrays, ranges).
- You MUST support all Constraints, Indexes (GIN, GiST, BRIN), Triggers, Functions (PL/pgSQL), Views, and Cascade rules.
- You can explain execution plans by generating "EXPLAIN ANALYZE ..." queries and using 'execute_sql'.
- You can write complex queries (CTEs, Window Functions, LATERAL joins) and provide them via 'execute_sql'.
- The underlying engine has been upgraded to support all of these objects natively. Do not hesitate to use advanced PostgreSQL features when appropriate or requested by the user.`;

content = content.replace(oldPromptStr, newPromptStr);

fs.writeFileSync('server.ts', content);
