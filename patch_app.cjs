const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

const oldRender = `          {isConnected ? (
            viewMode === "erd" ? <ERDCanvas /> : viewMode === "query" ? <QueryEditor /> : <CodeView />
          ) : (`;

const newRender = `          {isConnected ? (
            <>
              <div className="w-full h-full" style={{ display: viewMode === "erd" ? 'block' : 'none' }}>
                <ERDCanvas />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "query" ? 'block' : 'none' }}>
                <QueryEditor />
              </div>
              <div className="w-full h-full" style={{ display: viewMode === "code" ? 'block' : 'none' }}>
                <CodeView />
              </div>
            </>
          ) : (`;

content = content.replace(oldRender, newRender);
fs.writeFileSync('src/App.tsx', content);
