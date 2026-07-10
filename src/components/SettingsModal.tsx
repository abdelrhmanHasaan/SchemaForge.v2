import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "../store/appStore.ts";
import { useAIAgentStore } from "../store/aiAgentStore.ts";
import { X, Settings, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export function SettingsModal() {
  const { isSettingsOpen, setSettingsOpen, theme, setTheme } = useAppStore();
  const { 
    providers, 
    selectedProvider, 
    setSelectedProvider, 
    setProviderKey, 
    setProviderBaseUrl,
    testConnection,
    isTestingConnection,
    connectionStatus,
    availableModels,
    selectedModel,
    setSelectedModel,
    fetchModels
  } = useAIAgentStore();

  useEffect(() => {
    if (isSettingsOpen && connectionStatus.status === "idle") {
      fetchModels();
    }
  }, [isSettingsOpen]);

  const handleSave = () => {
    setSettingsOpen(false);
    toast.success("Settings saved");
  };

  const handleTestAPI = async () => {
    await testConnection();
    const status = useAIAgentStore.getState().connectionStatus;
    if (status.status === "success") {
      toast.success(status.message);
    } else {
      toast.error(status.message);
    }
  };

  if (!isSettingsOpen) return null;

  const currentProvider = providers[selectedProvider];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      >
        <div className="glass-panel w-full max-w-2xl p-0 flex flex-col rounded-xl shadow-2xl border-[var(--surface-border)] max-h-[85vh]">
          <div className="flex items-center justify-between p-6 border-b border-[var(--surface-border)]">
            <div className="flex items-center space-x-2">
              <Settings className="w-5 h-5 text-[var(--text-muted)]" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">AI Provider & Settings</h2>
            </div>
            <button onClick={() => setSettingsOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          
          <div className="p-6 flex-1 overflow-y-auto space-y-6">
            
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">Provider</h3>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium text-[var(--text-muted)]">Select Provider</label>
                  <select
                    value={selectedProvider}
                    onChange={(e) => {
                      setSelectedProvider(e.target.value);
                      fetchModels();
                    }}
                    className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] transition-colors"
                  >
                    {Object.values(providers).map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium text-[var(--text-muted)]">API Key</label>
                  <input
                    type="password"
                    placeholder={`Enter ${currentProvider?.name || 'API'} Key`}
                    value={currentProvider?.apiKey || ''}
                    onChange={(e) => setProviderKey(selectedProvider, e.target.value)}
                    className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] transition-colors"
                  />
                </div>

                {selectedProvider !== "gemini" && selectedProvider !== "anthropic" && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-[var(--text-muted)]">Base URL (Optional)</label>
                    <input
                      type="text"
                      placeholder={
                        selectedProvider === "openrouter" ? "https://openrouter.ai/api/v1" :
                        selectedProvider === "nvidia" ? "https://integrate.api.nvidia.com/v1" :
                        "https://api.openai.com/v1"
                      }
                      value={currentProvider?.baseUrl || ''}
                      onChange={(e) => setProviderBaseUrl(selectedProvider, e.target.value)}
                      className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] transition-colors"
                    />
                  </div>
                )}
                
                <div className="pt-2">
                  <button
                    onClick={handleTestAPI}
                    disabled={isTestingConnection || !currentProvider?.apiKey}
                    className="w-full py-2 text-sm font-medium flex items-center justify-center space-x-2 bg-[var(--bg-elevated)] border border-[var(--surface-border)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] rounded transition-colors disabled:opacity-50"
                  >
                    {isTestingConnection ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-[var(--accent-green)]" />}
                    <span>Test Connection</span>
                  </button>
                  
                  {connectionStatus.status !== "idle" && (
                    <div className={`mt-3 p-3 text-xs rounded border flex items-start space-x-2 ${
                      connectionStatus.status === "success" 
                        ? 'bg-[var(--accent-green)]/10 border-[var(--accent-green)]/30 text-[var(--accent-green)]' 
                        : 'bg-[var(--accent-red)]/10 border-[var(--accent-red)]/30 text-[var(--accent-red)]'
                    }`}>
                      {connectionStatus.status === "success" ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
                      <div>
                        <div className="font-bold">{connectionStatus.status === "success" ? "Connected Successfully" : "Connection Failed"}</div>
                        <div>{connectionStatus.message}</div>
                        {connectionStatus.responseTime && <div>Latency: {connectionStatus.responseTime}ms</div>}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider">Model Selection</h3>
                
                {availableModels.length > 0 ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-[var(--text-muted)]">Default Model</label>
                      <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] transition-colors"
                      >
                        {availableModels.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>
                    
                    {selectedModel && availableModels.find(m => m.id === selectedModel) && (
                      <div className="p-3 bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded text-xs space-y-2">
                        {(() => {
                          const m = availableModels.find(m => m.id === selectedModel)!;
                          return (
                            <>
                              <div className="flex justify-between">
                                <span className="text-[var(--text-muted)]">Context Window:</span>
                                <span>{m.contextWindow.toLocaleString()} tokens</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[var(--text-muted)]">Vision Support:</span>
                                <span className={m.capabilities.vision ? "text-[var(--accent-green)]" : ""}>{m.capabilities.vision ? "Yes" : "No"}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[var(--text-muted)]">Tool Calling:</span>
                                <span className={m.capabilities.functionCalling ? "text-[var(--accent-green)]" : ""}>{m.capabilities.functionCalling ? "Yes" : "No"}</span>
                              </div>
                            </>
                          )
                        })()}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-32 flex flex-col items-center justify-center bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded text-[var(--text-muted)] text-sm">
                    <p>No models available.</p>
                    <p className="text-xs mt-1">Test connection to fetch models.</p>
                  </div>
                )}
                
                <h3 className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-wider mt-6 pt-4 border-t border-[var(--surface-border)]">App Settings</h3>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-[var(--text-muted)]">Theme</label>
                  <select
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as "light" | "dark" | "system")}
                    className="w-full bg-[var(--bg-primary)] border border-[var(--surface-border)] rounded-md px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-blue)] transition-colors"
                  >
                    <option value="light">Light Mode</option>
                    <option value="dark">Dark Mode</option>
                    <option value="system">System Default</option>
                  </select>
                </div>
              </div>
            </div>

          </div>
          
          <div className="flex justify-end items-center p-6 border-t border-[var(--surface-border)] bg-[var(--bg-elevated)]">
            <div className="flex space-x-3">
              <button
                onClick={() => setSettingsOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-2 text-sm font-medium bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-[var(--text-primary)] rounded transition-colors"
              >
                Save & Close
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
