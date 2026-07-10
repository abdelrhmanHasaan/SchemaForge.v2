const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldActions = `Available Actions:
1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex, foreignKey }] }
2. modify_table: { name: string, columns: [...] }
3. rename_table: { oldName: string, newName: string }
4. delete_table: { name: string }
5. execute_sql: { sql: string }
6. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'
7. change_view_mode: { mode: string } // 'erd', 'query', 'code'
8. write_file: { path: string, content: string }`;

const newActions = `Available Actions:
1. create_table: { name: string, columns: [{ name, type, nullable, isPrimaryKey, isUnique, default, isIndex }] }
2. alter_table: { name: string, columns: [...] }
3. rename_table: { oldName: string, newName: string }
4. drop_table: { name: string }
5. execute_sql: { sql: string }
6. create_relationship: { sourceTable: string, columnName: string, foreignTableName: string, foreignColumnName: string }
7. navigate: { view: string } // 'erd', 'query', 'code'
8. focus_editor: {}
9. select_node: { tableName: string }
10. zoom_canvas: { zoom: number }
11. center_canvas: {}
12. refresh_schema: {}
13. apply_migration: {}
14. open_drawer: {}
15. open_modal: { modal: string } // 'settings', 'tableWizard', 'sqlImport', 'deploy'`;

content = content.replace(oldActions, newActions);
fs.writeFileSync('server.ts', content);
