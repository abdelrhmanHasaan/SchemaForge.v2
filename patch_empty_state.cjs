const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const emptyStateOld = `{messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
              <Bot className="w-12 h-12 text-[var(--text-muted)]" />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">I am SQLTRONE, your Autonomous Agent</p>
                <p className="text-xs text-[var(--text-muted)] mt-1 max-w-[200px]">I can build tables, run queries, navigate the app, and write code.</p>
              </div>
            </div>
          )}`;

const emptyStateNew = `{messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
              <div className="w-16 h-16 bg-[var(--accent-purple)]/10 rounded-2xl flex items-center justify-center">
                <Bot className="w-8 h-8 text-[var(--accent-purple)]" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">I am SQLTRONE</h3>
                <p className="text-sm text-[var(--text-muted)] max-w-[240px] mx-auto">Your autonomous Postgres database architect. I can build schemas, run complex queries, and assist with coding.</p>
              </div>
              <div className="grid grid-cols-1 gap-2 w-full max-w-[280px]">
                <button onClick={() => setInput("Create a complete e-commerce schema with products, orders, and users")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">E-Commerce Schema</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Products, orders, users tables</span>
                </button>
                <button onClick={() => setInput("Write a query to find the top 5 users by total order value")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">Top Users Query</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Complex join and aggregation</span>
                </button>
                <button onClick={() => setInput("Add an index to the orders table on user_id")} className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group">
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">Optimize Performance</span>
                  <span className="text-[10px] text-[var(--text-muted)]">Add indexes to foreign keys</span>
                </button>
              </div>
            </div>
          )}`;

content = content.replace(emptyStateOld, emptyStateNew);
fs.writeFileSync('src/components/AIPanel.tsx', content);
