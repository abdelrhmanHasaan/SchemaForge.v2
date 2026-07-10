const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const oldExecuteAction = `  const executeAction = (action: any) => {
    switch (action.type) {
      case "create_table":
      case "modify_table":
        const newTables = [...useAppStore.getState().tables];
        const idx = newTables.findIndex(t => t.name === action.payload.name);
        const sanitizedChange = {
          name: action.payload.name,
          columns: action.payload.columns || [],
          foreignKeys: action.payload.foreignKeys || []
        };
        if (idx >= 0) newTables[idx] = sanitizedChange;
        else newTables.push(sanitizedChange);
        setTables(newTables);
        break;
      case "delete_table":
        setTables(useAppStore.getState().tables.filter(t => t.name !== action.payload.name));
        break;
      case "change_view_mode":
        setViewMode(action.payload.mode);
        break;
      case "open_modal":
        if (action.payload.modal === "settings") setSettingsOpen(true);
        if (action.payload.modal === "tableWizard") setTableWizardOpen(true);
        if (action.payload.modal === "sqlImport") setSqlImportOpen(true);
        if (action.payload.modal === "deploy") setDeployModalOpen(true);
        break;
      case "execute_sql":
        useAppStore.getState().setQuerySql(action.payload.sql);
        useAppStore.getState().setViewMode("query");
        break;
      case "write_file":
        console.log("Writing to file", action.payload.path);
        break;
    }
  };`;

const newExecuteAction = `  const executeAction = (action: any) => {
    const state = useAppStore.getState();
    switch (action.type) {
      case "create_table":
      case "modify_table":
      case "alter_table":
      case "createTable":
      case "alterTable":
      case "update_table":
        const newTables = [...state.tables];
        const idx = newTables.findIndex(t => t.name === action.payload.name);
        const sanitizedChange = {
          name: action.payload.name,
          columns: action.payload.columns || (idx >= 0 ? newTables[idx].columns : []),
          foreignKeys: action.payload.foreignKeys || (idx >= 0 ? newTables[idx].foreignKeys : [])
        };
        if (idx >= 0) newTables[idx] = sanitizedChange;
        else newTables.push(sanitizedChange);
        state.setTables(newTables, \`AI applied \${action.type} to \${action.payload.name}\`);
        break;
      case "delete_table":
      case "deleteTable":
      case "drop_table":
        state.setTables(state.tables.filter(t => t.name !== action.payload.name), \`AI deleted table \${action.payload.name}\`);
        break;
      case "rename_table":
        const renTables = [...state.tables];
        const rIdx = renTables.findIndex(t => t.name === action.payload.oldName);
        if (rIdx >= 0) {
          renTables[rIdx].name = action.payload.newName;
          state.setTables(renTables, \`AI renamed table \${action.payload.oldName} to \${action.payload.newName}\`);
        }
        break;
      case "create_relationship":
      case "createRelationship":
        const relTables = [...state.tables];
        const sIdx = relTables.findIndex(t => t.name === action.payload.sourceTable);
        if (sIdx >= 0) {
          relTables[sIdx].foreignKeys.push({
            constraintName: action.payload.constraintName || 'fk_' + Date.now(),
            columnName: action.payload.columnName,
            foreignTableName: action.payload.foreignTableName,
            foreignColumnName: action.payload.foreignColumnName
          });
          state.setTables(relTables, \`AI added relationship on \${action.payload.sourceTable}\`);
        }
        break;
      case "change_view_mode":
      case "navigate":
      case "openTab":
        state.setViewMode(action.payload.mode || action.payload.tab || action.payload.view || "erd");
        break;
      case "open_modal":
        if (action.payload.modal === "settings") state.setSettingsOpen(true);
        if (action.payload.modal === "tableWizard") state.setTableWizardOpen(true);
        if (action.payload.modal === "sqlImport") state.setSqlImportOpen(true);
        if (action.payload.modal === "deploy") state.setDeployModalOpen(true);
        break;
      case "execute_sql":
      case "executeSQL":
        state.setQuerySql(action.payload.sql);
        state.setViewMode("query");
        // trigger a global event for the query editor to execute if needed
        window.dispatchEvent(new CustomEvent('ai_execute_sql', { detail: action.payload.sql }));
        break;
      case "refresh_schema":
      case "refreshSchema":
      case "refresh_erd":
      case "refreshERD":
        window.dispatchEvent(new Event('ai_refresh_erd'));
        break;
      case "zoomCanvas":
      case "zoom_canvas":
        window.dispatchEvent(new CustomEvent('ai_zoom_canvas', { detail: action.payload.zoom }));
        break;
      case "centerCanvas":
      case "center_canvas":
        window.dispatchEvent(new Event('ai_center_canvas'));
        break;
      case "selectNode":
      case "select_node":
        window.dispatchEvent(new CustomEvent('ai_select_node', { detail: action.payload.nodeId || action.payload.tableName }));
        break;
      case "focusEditor":
      case "focus_editor":
        window.dispatchEvent(new Event('ai_focus_editor'));
        break;
      case "openDrawer":
      case "open_drawer":
        if (!state.isAIPanelOpen) state.toggleAIPanel();
        break;
      case "updateDrawer":
      case "update_drawer":
         // Will be handled natively as new messages come in
        break;
      case "applyMigration":
      case "apply_migration":
        state.pushHistory(\`AI applied migration\`);
        toast.success("Applied Migration");
        break;
      case "write_file":
        console.log("Writing to file", action.payload.path);
        break;
    }
  };`;

content = content.replace(oldExecuteAction, newExecuteAction);

fs.writeFileSync('src/components/AIPanel.tsx', content);
