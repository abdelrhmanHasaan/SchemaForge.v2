import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { atomDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  FileText,
  Info,
  Loader2,
  Paperclip,
  Play,
  Rocket,
  Save,
  Send,
  Sparkles,
  User,
  X,
  Zap,
} from "lucide-react";

import { useAppStore } from "../../store/appStore";
import { useAIAgentStore } from "../../store/aiAgentStore";
import { extractFileText, streamChat } from "../../lib/api";
import { applyActionBatch, categorizeActions, executeAIAction, getActionIcon, getActionLabel, markApplied } from "../../lib/actions/executor";
import type { AIAction } from "../../lib/actions/types";
import { dispatchEvent, AppEvents } from "../../lib/events";
import { deployDraftSchema } from "../../lib/deploy";

type AIStatus = "idle" | "thinking" | "generating" | "complete";

const SUGGESTIONS = [
  {
    title: "E-Commerce Schema",
    hint: "Products, orders, users tables",
    prompt: "Create a complete e-commerce schema with products, orders, and users",
  },
  {
    title: "🔍 Recommend Improvements",
    hint: "Get AI schema recommendations",
    prompt: "Analyze my current schema and recommend improvements",
  },
  {
    title: "Blog Platform Schema",
    hint: "Posts, comments, tags with M:N relations",
    prompt: "Create a blog platform schema with posts, authors, comments and tags including many-to-many post_tags",
  },
];

export function AIPanel() {
  const isAIPanelOpen = useAppStore((s) => s.isAIPanelOpen);
  const toggleAIPanel = useAppStore((s) => s.toggleAIPanel);
  const tables = useAppStore((s) => s.tables);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);

  const {
    providers,
    selectedProvider,
    selectedModel,
    messages,
    addMessage,
    updateMessage,
    clearMessages,
    appliedActions,
  } = useAIAgentStore();

  const [input, setInput] = useState("");
  const [aiStatus, setAiStatus] = useState<AIStatus>("idle");
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [expandedRecs, setExpandedRecs] = useState<Set<string>>(new Set());

  const currentProvider = providers[selectedProvider];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, aiStatus]);

  if (!isAIPanelOpen) return null;

  /* ---------------------------------------------------------------- */
  /* Chat                                                              */
  /* ---------------------------------------------------------------- */

  const buildAppState = () => {
    const s = useAppStore.getState();
    return {
      viewMode: s.viewMode,
      querySql: s.querySql,
      isConnected: s.isConnected,
      connectionConfig: s.connectionConfig
        ? { ...s.connectionConfig, password: "[REDACTED]" }
        : null,
      tableCount: s.tables.length,
    };
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsExtracting(true);
    try {
      const text = await extractFileText(file);
      setAttachedFile({ name: file.name, content: text });
      toast.success(`Attached ${file.name}`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !attachedFile) || aiStatus !== "idle") return;

    if (!currentProvider?.apiKey) {
      toast.error("Please configure your AI Provider API Key in Settings first.");
      setSettingsOpen(true);
      return;
    }

    let fullInput = input.trim();
    if (attachedFile) {
      fullInput += `\n\n[Attached File: ${attachedFile.name}]\n${attachedFile.content}`;
    }

    const userMessage = fullInput || `[Sent File: ${attachedFile?.name}]`;
    setInput("");
    setAttachedFile(null);

    addMessage({ role: "user", content: userMessage });
    setAiStatus("thinking");

    try {
      const history = messages.map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("model" as const),
        content: m.content,
      }));

      const msgId = addMessage({ role: "assistant", content: "" });
      setAiStatus("generating");

      const fullText = await streamChat(
        {
          prompt: fullInput,
          tables,
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          model: selectedModel || undefined,
          baseUrl: currentProvider.baseUrl,
          messages: history,
          appState: buildAppState(),
        },
        {
          onText: (text) => updateMessage(msgId, { content: text }),
          onUsage: (usage) => updateMessage(msgId, { usage }),
          onError: (error) => {
            addMessage({ role: "system", content: `Error: ${error}` });
            setAiStatus("idle");
          },
        },
      );

      // Parse the trailing ```json [...]``` action block into review cards
      const actionMatch = fullText.match(/```json\s*(\[[\s\S]*?\])\s*```/);
      if (actionMatch) {
        try {
          const actions = JSON.parse(actionMatch[1]) as AIAction[];
          const cleanText = fullText.replace(/```json\s*\[[\s\S]*?\]\s*```/, "").trim();
          updateMessage(msgId, { content: cleanText, toolCalls: actions.length > 0 ? actions : undefined });
        } catch (e) {
          console.error("Failed to parse actions", e);
        }
      }

      setAiStatus("complete");
      setTimeout(() => setAiStatus("idle"), 2000);
    } catch (err: any) {
      addMessage({ role: "system", content: `Connection Error: ${err.message}` });
      setAiStatus("idle");
    }
  };

  /** Applies pending cards; falls back to asking the model to extract actions. */
  const handleForceImplement = async (msg: any) => {
    if (msg.toolCalls && msg.toolCalls.length > 0) {
      applyActionBatch(msg.toolCalls, msg.id);
      toast.success("Actions applied to ERD draft");
      return;
    }

    // Force extraction if the AI failed to emit a JSON block
    setAiStatus("thinking");
    try {
      const fullText = await streamChat(
        {
          prompt:
            "Extract the schema changes, tables, and relationships described in the following text and output them strictly as a JSON array of action objects (create_table / create_relationship / drop_table). No other text.\n\n" +
            msg.content,
          tables: [],
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          model: selectedModel || undefined,
          baseUrl: currentProvider.baseUrl,
          messages: [],
        },
        {},
      );

      const jsonStart = fullText.indexOf("[");
      const jsonEnd = fullText.lastIndexOf("]");
      if (jsonStart === -1 || jsonEnd === -1) {
        toast.error("No actionable schema changes found in this message.");
        return;
      }

      const actions = JSON.parse(fullText.substring(jsonStart, jsonEnd + 1));
      updateMessage(msg.id, { toolCalls: actions });
      applyActionBatch(actions, msg.id);
      useAppStore.getState().setViewMode("erd");
      toast.success("Successfully extracted and implemented schema!");
    } catch (err: any) {
      toast.error(`Extraction failed: ${err.message}`);
    } finally {
      setAiStatus("idle");
    }
  };

  const applySingleAction = (action: AIAction, msgId: string, idx: number) => {
    const key = `${msgId}-${idx}`;
    if (appliedActions.has(key)) return;
    executeAIAction(action);
    markApplied(key);
  };

  const applyRecommendation = (action: AIAction, msgId: string, idx: number) => {
    const key = `${msgId}-${idx}`;
    if (appliedActions.has(key)) return;
    if (action.payload?.fixActions) {
      action.payload.fixActions.forEach((fa: AIAction) => executeAIAction(fa));
    }
    markApplied(key);
    toast.success(`Applied: ${action.payload?.title || "Recommendation"}`);
  };

  const areAllApplied = (actions: any[], msgId: string) =>
    actions.every((_, idx) => appliedActions.has(`${msgId}-${idx}`));

  const countUnapplied = (actions: any[], msgId: string) =>
    actions.filter((_, idx) => !appliedActions.has(`${msgId}-${idx}`)).length;

  const getSeverityClass = (severity: string) =>
    ["critical", "high", "medium", "low"].includes(severity?.toLowerCase())
      ? `severity-${severity.toLowerCase()}`
      : "severity-medium";

  const getSeverityIcon = (severity: string) => {
    const s = severity?.toLowerCase();
    return s === "critical" || s === "high" ? (
      <AlertTriangle className="w-3 h-3" />
    ) : (
      <Info className="w-3 h-3" />
    );
  };

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  return (
    <motion.div
      initial={{ opacity: 0, x: 400 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className="fixed right-0 top-0 bottom-0 w-96 glass-panel border-l border-[var(--surface-border)] shadow-2xl z-40 flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)]">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-full bg-[var(--accent-purple)]/20 flex items-center justify-center">
            <Bot className="w-4 h-4 text-[var(--accent-purple)]" />
          </div>
          <div>
            <h2 className="font-bold text-[var(--text-primary)]">SQLTRONE</h2>
            <div className="flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)]" />
              <span className="text-xs text-[var(--text-muted)]">{currentProvider?.name || "Ready"}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => clearMessages()}
            className="p-1.5 hover:bg-[var(--bg-hover)] rounded text-[var(--text-muted)] text-xs font-medium transition-colors"
            title="Clear chat"
          >
            Clear
          </button>
          <button
            onClick={toggleAIPanel}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
            <div className="w-16 h-16 bg-[var(--accent-purple)]/10 rounded-2xl flex items-center justify-center">
              <Bot className="w-8 h-8 text-[var(--accent-purple)]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">I am SQLTRONE</h3>
              <p className="text-sm text-[var(--text-muted)] max-w-[240px] mx-auto">
                Your autonomous Postgres database architect. Just describe your idea in plain words —
                I'll design the tables and you can push everything live with one click.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 w-full max-w-[280px]">
              {SUGGESTIONS.map((sg) => (
                <button
                  key={sg.title}
                  onClick={() => setInput(sg.prompt)}
                  className="text-left px-4 py-3 rounded-xl border border-[var(--surface-border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-all flex flex-col group"
                >
                  <span className="text-xs font-bold text-[var(--text-primary)] mb-1 group-hover:text-[var(--accent-purple)] transition-colors">
                    {sg.title}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">{sg.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[85%] rounded-lg p-3 text-sm ${
                msg.role === "user"
                  ? "bg-[var(--accent-blue)] text-[var(--text-primary)]"
                  : msg.role === "system"
                  ? "bg-[var(--accent-red)]/10 text-[var(--accent-red)] border border-[var(--accent-red)]/20"
                  : "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--surface-border)]"
              }`}
            >
              {msg.role === "user" && <User className="w-4 h-4 mb-2 opacity-70" />}
              {msg.role === "assistant" && <Bot className="w-4 h-4 mb-2 text-[var(--accent-purple)]" />}

              <div className="text-sm markdown-body overflow-x-hidden">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ node, ...props }) => <h1 className="text-lg font-bold mt-4 mb-2" {...props} />,
                    h2: ({ node, ...props }) => <h2 className="text-md font-bold mt-3 mb-2" {...props} />,
                    h3: ({ node, ...props }) => <h3 className="text-sm font-bold mt-2 mb-1" {...props} />,
                    p: ({ node, ...props }) => <p className="mb-2 leading-relaxed whitespace-pre-wrap" {...props} />,
                    ul: ({ node, ...props }) => <ul className="list-disc pl-4 mb-2 space-y-1" {...props} />,
                    ol: ({ node, ...props }) => <ol className="list-decimal pl-4 mb-2 space-y-1" {...props} />,
                    a: ({ node, ...props }) => (
                      <a className="text-[var(--accent-blue)] hover:underline" target="_blank" rel="noopener noreferrer" {...props} />
                    ),
                    blockquote: ({ node, ...props }) => (
                      <blockquote className="border-l-2 border-[var(--surface-border)] pl-3 italic text-[var(--text-muted)] my-2" {...props} />
                    ),
                    table: ({ node, ...props }) => (
                      <div className="overflow-x-auto my-3 rounded border border-[var(--surface-border)]">
                        <table className="min-w-full divide-y divide-[var(--surface-border)]" {...props} />
                      </div>
                    ),
                    th: ({ node, ...props }) => (
                      <th className="px-3 py-2 text-left text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider" {...props} />
                    ),
                    td: ({ node, ...props }) => (
                      <td className="px-3 py-2 whitespace-nowrap text-sm border-t border-[var(--surface-border)]" {...props} />
                    ),
                    code(props) {
                      const { children, className, node, ref, ...rest } = props as any;
                      const match = /language-(\w+)/.exec(className || "");
                      const isSql = match && ["sql", "postgresql", "pgsql"].includes(match[1]);
                      const codeString = String(children).replace(/\n$/, "");

                      // Hide internal AI action JSON blocks from chat preview
                      if (match && match[1] === "json" && (codeString.includes('"type":') || codeString.trim().startsWith("["))) {
                        return (
                          <div className="flex items-center space-x-2 my-3 p-3 bg-[var(--bg-elevated)] rounded-lg border border-[var(--surface-border)] shadow-sm">
                            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-purple)]" />
                            <span className="text-xs font-medium text-[var(--text-muted)]">Receiving schema actions...</span>
                          </div>
                        );
                      }

                      if (!match) {
                        return (
                          <code className="bg-[var(--bg-elevated)] text-[var(--accent-purple)] px-1.5 py-0.5 rounded text-xs font-mono">
                            {children}
                          </code>
                        );
                      }

                      return (
                        <div className="relative group my-3 rounded-md overflow-hidden border border-[var(--surface-border)]">
                          <div className="flex justify-between items-center bg-[var(--bg-elevated)] px-3 py-1 border-b border-[var(--surface-border)] flex-wrap gap-1">
                            <span className="text-xs font-mono text-[var(--text-muted)]">{isSql ? "postgresql" : match[1]}</span>
                            <div className="flex items-center space-x-3 flex-wrap">
                              {isSql && <SqlCodeToolbar sql={codeString} />}
                              <button
                                onClick={() => navigator.clipboard.writeText(codeString)}
                                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center space-x-1"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </button>
                            </div>
                          </div>
                          <SyntaxHighlighter
                            {...rest}
                            PreTag="div"
                            language={isSql ? "sql" : match[1]}
                            style={atomDark}
                            customStyle={{ margin: 0, padding: "1rem", background: "var(--bg-primary)" }}
                          >
                            {codeString}
                          </SyntaxHighlighter>
                        </div>
                      );
                    },
                  }}
                >
                  {msg.content}
                </ReactMarkdown>
              </div>

              {/* ---------- Action cards ---------- */}
              {msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0 && (() => {
                const { regular, recommendations, hasDeployAction } = categorizeActions(msg.toolCalls);
                const allApplied = areAllApplied(msg.toolCalls, msg.id);
                const unappliedCount = countUnapplied(msg.toolCalls, msg.id);
                const isDbConnected =
                  useAppStore.getState().isConnected && !!useAppStore.getState().connectionConfig;

                return (
                  <div className="mt-3 pt-3 border-t border-[var(--surface-border)]">
                    {regular.length > 0 && (
                      <>
                        <div className="flex items-center space-x-2 mb-3">
                          <Sparkles className="w-4 h-4 text-[var(--accent-purple)]" />
                          <p className="text-xs font-bold text-[var(--text-primary)]">Schema Actions</p>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              allApplied
                                ? "bg-[var(--accent-green)]/20 text-[var(--accent-green)]"
                                : "bg-[var(--accent-purple)]/20 text-[var(--accent-purple)]"
                            }`}
                          >
                            {allApplied ? "All Applied ✓" : `${regular.length} ${regular.length === 1 ? "action" : "actions"}`}
                          </span>
                        </div>

                        <div className="space-y-2 mb-3">
                          {regular.map(({ action, idx }) => {
                            const actionKey = `${msg.id}-${idx}`;
                            const isApplied = appliedActions.has(actionKey);
                            return (
                              <div
                                key={idx}
                                className={`action-card p-2.5 rounded-lg text-xs ${
                                  isApplied
                                    ? "bg-[var(--accent-green)]/5 border-[var(--accent-green)]/20"
                                    : "bg-[var(--bg-primary)]"
                                }`}
                                style={{ animationDelay: `${idx * 0.08}s` }}
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="text-sm">{getActionIcon(action)}</span>
                                  <span className="font-medium text-[var(--text-primary)] flex-1 leading-tight">
                                    {getActionLabel(action)}
                                  </span>
                                  {isApplied ? (
                                    <span className="implement-btn-applied flex items-center space-x-1 px-2 py-1 rounded-md text-[10px] font-bold text-[var(--accent-green)]">
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Applied</span>
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() => applySingleAction(action, msg.id, idx)}
                                      className="implement-btn flex items-center space-x-1 px-2.5 py-1 rounded-md text-[10px] font-bold text-white shadow-sm"
                                    >
                                      <Zap className="w-3 h-3" />
                                      <span>Apply</span>
                                    </button>
                                  )}
                                </div>

                                {(action.type === "create_table" || action.type === "alter_table" || action.type === "modify_table") &&
                                  action.payload?.columns && (
                                    <ColumnPreview payload={action.payload} />
                                  )}
                              </div>
                            );
                          })}
                        </div>

                        {!allApplied && unappliedCount > 0 && (
                          <div className="space-y-2 mb-3">
                            <div className="flex space-x-2">
                              <button
                                onClick={() => handleForceImplement(msg)}
                                className="implement-btn implement-btn-green flex-1 py-2 text-xs font-bold rounded-lg flex justify-center items-center space-x-1.5 text-white shadow-sm"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Apply All ({unappliedCount})</span>
                              </button>
                              <button
                                onClick={() => {
                                  updateMessage(msg.id, { toolCalls: undefined });
                                  toast.info("Actions dismissed");
                                }}
                                className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--accent-red)]/30 text-[var(--accent-red)] hover:bg-[var(--accent-red)]/10 transition-all"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* One-click smart apply → DB */}
                            {(isDbConnected || hasDeployAction) && (
                              <button
                                onClick={async () => {
                                  // Apply the pending cards first: deploying alone
                                  // would push the *previous* draft to the database.
                                  applyActionBatch(msg.toolCalls, msg.id);
                                  await deployDraftSchema({ toastId: "panel-deploy" });
                                }}
                                title="Applies all pending actions then pushes the schema to your PostgreSQL server"
                                className="w-full py-2.5 text-xs font-bold rounded-lg flex justify-center items-center space-x-2 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white shadow-md transition-all"
                              >
                                <Database className="w-4 h-4" />
                                <span>⚡ Apply Everything to Database</span>
                              </button>
                            )}
                          </div>
                        )}

                        {allApplied && (isDbConnected || hasDeployAction) && (
                          <button
                            onClick={() => deployDraftSchema({ toastId: "panel-deploy" })}
                            className="w-full py-2.5 mb-3 text-xs font-bold rounded-lg flex justify-center items-center space-x-2 bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white shadow-md transition-all"
                          >
                            <Database className="w-4 h-4" />
                            <span>⚡ Deploy to Database</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* Recommendations */}
                    {recommendations.length > 0 && (
                      <>
                        <div className="flex items-center space-x-2 mb-3 mt-2">
                          <Rocket className="w-4 h-4 text-[var(--accent-purple)]" />
                          <p className="text-xs font-bold text-[var(--text-primary)]">Recommendations</p>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-[var(--accent-purple)]/20 text-[var(--accent-purple)]">
                            {recommendations.length}
                          </span>
                        </div>

                        <div className="space-y-2.5 mb-3">
                          {recommendations.map(({ action, idx }) => {
                            const actionKey = `${msg.id}-${idx}`;
                            const isApplied = appliedActions.has(actionKey);
                            const recKey = `${msg.id}-rec-${idx}`;
                            const isExpanded = expandedRecs.has(recKey);
                            const severity = action.payload?.severity || "medium";
                            const fixCount = action.payload?.fixActions?.length || 0;

                            return (
                              <div
                                key={idx}
                                className={`recommendation-card rounded-xl p-3 text-xs ${isApplied ? "opacity-75" : ""}`}
                                style={{ animationDelay: `${idx * 0.1}s` }}
                              >
                                <div className="flex items-start space-x-2">
                                  <span className="text-base mt-0.5">💡</span>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center space-x-2 mb-1">
                                      <span
                                        className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${getSeverityClass(severity)}`}
                                      >
                                        {getSeverityIcon(severity)}
                                        <span>{severity}</span>
                                      </span>
                                    </div>
                                    <p className="font-semibold text-[var(--text-primary)] text-[11px] leading-tight mb-1">
                                      {action.payload?.title || "Recommendation"}
                                    </p>
                                    <p className="text-[var(--text-muted)] text-[10px] leading-relaxed">
                                      {action.payload?.description || ""}
                                    </p>
                                  </div>
                                </div>

                                {fixCount > 0 && (
                                  <div className="mt-2">
                                    <button
                                      onClick={() =>
                                        setExpandedRecs((prev) => {
                                          const next = new Set(prev);
                                          next.has(recKey) ? next.delete(recKey) : next.add(recKey);
                                          return next;
                                        })
                                      }
                                      className="flex items-center space-x-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                                    >
                                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                      <span>
                                        {fixCount} fix {fixCount === 1 ? "action" : "actions"}
                                      </span>
                                    </button>

                                    {isExpanded && (
                                      <div className="mt-2 pl-2 border-l-2 border-[var(--surface-border)]/50 space-y-1">
                                        {action.payload.fixActions.map((fa: any, fi: number) => (
                                          <div key={fi} className="text-[10px] text-[var(--text-muted)] flex items-center space-x-1.5">
                                            <span>{getActionIcon(fa)}</span>
                                            <span>{getActionLabel(fa)}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="mt-2.5 flex justify-end">
                                  {isApplied ? (
                                    <span className="implement-btn-applied flex items-center space-x-1 px-3 py-1.5 rounded-lg text-[10px] font-bold text-[var(--accent-green)]">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Implemented</span>
                                    </span>
                                  ) : (
                                    <button
                                      onClick={() => applyRecommendation(action, msg.id, idx)}
                                      className="implement-btn flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold text-white shadow-md"
                                    >
                                      <Rocket className="w-3.5 h-3.5" />
                                      <span>Implement</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {allApplied && regular.length > 0 && recommendations.length === 0 && (
                      <div className="flex items-center space-x-1.5 text-xs text-[var(--accent-green)] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>All actions implemented successfully</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Fallback implement button for messages without structured actions */}
              {msg.role === "assistant" && (!msg.toolCalls || msg.toolCalls.length === 0) && (
                <div className="mt-3 pt-3 border-t border-[var(--surface-border)] flex justify-end">
                  <button
                    onClick={() => handleForceImplement(msg)}
                    className="implement-btn flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-md w-full justify-center"
                  >
                    <Zap className="w-4 h-4" />
                    <span>Implement</span>
                  </button>
                </div>
              )}

              {/* Token usage */}
              {msg.role === "assistant" && msg.usage && (
                <div className="mt-2 pt-2 border-t border-[var(--surface-border)] flex justify-between items-center text-[10px] text-[var(--text-muted)] font-mono">
                  <div className="flex space-x-3">
                    <span>P: {msg.usage.promptTokens.toLocaleString()}</span>
                    <span>C: {msg.usage.completionTokens.toLocaleString()}</span>
                    <span className="font-bold text-[var(--text-primary)]">T: {msg.usage.totalTokens.toLocaleString()}</span>
                  </div>
                  {msg.usage.cost !== undefined && (
                    <div className="font-bold text-[var(--accent-green)]">${msg.usage.cost.toFixed(5)}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {aiStatus !== "idle" && (
          <div className="flex items-start mb-2">
            <div className="bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-full py-2 px-4 flex items-center space-x-3 shadow-sm max-w-fit">
              {aiStatus === "thinking" && <Loader2 className="w-4 h-4 text-[var(--accent-purple)] animate-spin" />}
              {aiStatus === "generating" && <Bot className="w-4 h-4 text-[var(--accent-blue)] animate-pulse" />}
              {aiStatus === "complete" && <Sparkles className="w-4 h-4 text-[var(--accent-green)]" />}
              <span className="text-sm font-medium text-[var(--text-primary)]">
                {aiStatus === "thinking" && "Thinking..."}
                {aiStatus === "generating" && "Generating..."}
                {aiStatus === "complete" && "Complete"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-4 border-t border-[var(--surface-border)] bg-[var(--bg-primary)]">
        {attachedFile && (
          <div className="mb-2 p-2 bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded flex items-center justify-between">
            <div className="flex items-center space-x-2 overflow-hidden">
              <FileText className="w-4 h-4 text-[var(--text-muted)] flex-shrink-0" />
              <span className="text-xs text-[var(--text-primary)] truncate">{attachedFile.name}</span>
            </div>
            <button
              onClick={() => setAttachedFile(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        <div className="relative flex items-center">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept=".pdf,.docx,.sql,.txt,.csv,.json,.ts,.js,.md"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isExtracting}
            className="absolute left-2 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50"
          >
            {isExtracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
            placeholder="Describe your database in plain words..."
            className="w-full bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-purple)] transition-colors"
          />
          <button
            onClick={handleSend}
            disabled={(!input.trim() && !attachedFile) || aiStatus !== "idle"}
            className="absolute right-2 p-1.5 bg-[var(--accent-purple)] text-[var(--text-primary)] rounded hover:brightness-110 transition-all disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
          </button>
        </div>
        {!currentProvider?.apiKey && (
          <div className="mt-2 text-xs text-[var(--accent-red)] flex justify-between items-center">
            <span>API Key is not configured.</span>
            <button onClick={() => setSettingsOpen(true)} className="underline hover:text-[var(--text-primary)]">
              Settings
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                      */
/* ------------------------------------------------------------------ */

function ColumnPreview({ payload }: { payload: any }) {
  return (
    <div className="mt-2 pl-6 space-y-0.5">
      {payload.columns.slice(0, 5).map((col: any, ci: number) => (
        <div key={ci} className="text-[var(--text-muted)] font-mono text-[10px] leading-relaxed">
          {col.isPrimaryKey ? "🔑 " : "   "}
          {col.name} <span className="text-[var(--accent-blue)]">{col.type}</span>
          {col.nullable === false ? " NOT NULL" : ""}
          {col.isUnique ? " UNIQUE" : ""}
        </div>
      ))}
      {payload.columns.length > 5 && (
        <div className="text-[var(--text-muted)] text-[10px] pl-3">
          ...and {payload.columns.length - 5} more columns
        </div>
      )}
      {payload.foreignKeys?.length > 0 && (
        <div className="mt-1 pt-1 border-t border-[var(--surface-border)]/30">
          {payload.foreignKeys.map((fk: any, fi: number) => (
            <div key={fi} className="text-[var(--text-muted)] font-mono text-[10px] leading-relaxed">
              🔗 {fk.columnName} →{" "}
              <span className="text-[var(--accent-blue)]">
                {fk.foreignTableName}.{fk.foreignColumnName}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Toolbar rendered inside SQL code blocks in assistant messages. */
function SqlCodeToolbar({ sql }: { sql?: string }) {
  const run = () => {
    if (!sql) return;
    useAppStore.getState().setQuerySql(sql);
    useAppStore.getState().setViewMode("query");
    dispatchEvent(AppEvents.executeSql, sql);
    toast.success("Loaded into Query Editor");
  };

  return (
    <>
      <button
        onClick={run}
        className="text-xs text-[var(--accent-green)] flex items-center space-x-1 hover:brightness-125 transition-colors"
      >
        <Play className="w-3 h-3" />
        <span>Edit in Editor</span>
      </button>
      <button
        onClick={() => deployDraftSchema({ toastId: "code-deploy" })}
        title="Push your current draft schema to PostgreSQL"
        className="text-xs text-[var(--accent-blue)] flex items-center space-x-1 hover:brightness-125 transition-colors"
      >
        <Database className="w-3 h-3" />
        <span>Deploy Schema</span>
      </button>
      <button
        onClick={() => {
          useAppStore.getState().pushHistory("Saved migration snapshot");
          toast.success("Saved as Migration");
        }}
        className="text-xs text-[var(--text-primary)] flex items-center space-x-1 hover:brightness-125 transition-colors"
      >
        <Save className="w-3 h-3" />
        <span>Save Snapshot</span>
      </button>
    </>
  );
}



