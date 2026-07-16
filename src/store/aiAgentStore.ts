import { create } from "zustand";

export interface AIProvider {
  id: string;
  name: string;
  apiKey: string;
  baseUrl?: string;
}

export interface AIModel {
  id: string;
  name: string;
  contextWindow: number;
  pricing?: { prompt: number; completion: number };
  capabilities: {
    vision: boolean;
    functionCalling: boolean;
    reasoning: boolean;
    audio: boolean;
  };
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  toolCalls?: any[];
  timestamp: number;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cost?: number;
  };
}

interface AIAgentState {
  providers: Record<string, AIProvider>;
  selectedProvider: string;
  availableModels: AIModel[];
  selectedModel: string;
  isTestingConnection: boolean;
  connectionStatus: {
    status: "idle" | "success" | "error";
    message: string;
    responseTime?: number;
    lastTested?: number;
  };
  messages: Message[];
  isAgentPlanning: boolean;
  appliedActions: Set<string>; // tracks "msgId-actionIdx" keys
  
  // Actions
  setProviderKey: (providerId: string, key: string) => void;
  setProviderBaseUrl: (providerId: string, url: string) => void;
  setSelectedProvider: (providerId: string) => void;
  testConnection: () => Promise<void>;
  fetchModels: () => Promise<void>;
  setSelectedModel: (modelId: string) => void;
  addMessage: (message: Omit<Message, "id" | "timestamp">) => string;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  clearMessages: () => void;
  markActionApplied: (key: string) => void;
  clearAppliedActions: () => void;
}

export const useAIAgentStore = create<AIAgentState>((set, get) => ({
  providers: {
    gemini: { id: "gemini", name: "Google Gemini", apiKey: localStorage.getItem("gemini_key") || "" },
    openai: { id: "openai", name: "OpenAI", apiKey: localStorage.getItem("openai_key") || "" },
    anthropic: { id: "anthropic", name: "Anthropic", apiKey: localStorage.getItem("anthropic_key") || "" },
    openrouter: { id: "openrouter", name: "OpenRouter", apiKey: localStorage.getItem("openrouter_key") || "", baseUrl: localStorage.getItem("openrouter_base") || "https://openrouter.ai/api/v1" },
    nvidia: { id: "nvidia", name: "NVIDIA NIM", apiKey: localStorage.getItem("nvidia_key") || "", baseUrl: localStorage.getItem("nvidia_base") || "https://integrate.api.nvidia.com/v1" }
  },
  selectedProvider: localStorage.getItem("aiProvider") || "gemini",
  availableModels: (() => {
    try {
      const provider = localStorage.getItem("aiProvider") || "gemini";
      const cached = localStorage.getItem(`models_${provider}`);
      return cached ? JSON.parse(cached) : [];
    } catch { return []; }
  })(),
  selectedModel: localStorage.getItem("aiModel") || "",
  isTestingConnection: false,
  connectionStatus: { status: "idle", message: "" },
  messages: [],
  isAgentPlanning: false,
  appliedActions: new Set<string>(),

  setProviderKey: (providerId, key) => set((state) => {
    const updated = { ...state.providers, [providerId]: { ...state.providers[providerId], apiKey: key } };
    localStorage.setItem(`${providerId}_key`, key);
    return { providers: updated };
  }),
  
  setProviderBaseUrl: (providerId, url) => set((state) => {
    const updated = { ...state.providers, [providerId]: { ...state.providers[providerId], baseUrl: url } };
    localStorage.setItem(`${providerId}_base`, url);
    return { providers: updated };
  }),

  setSelectedProvider: (providerId) => {
    localStorage.setItem("aiProvider", providerId);
    // Immediately load cached models for the new provider
    let cachedModels: AIModel[] = [];
    let cachedSelectedModel = "";
    try {
      const cached = localStorage.getItem(`models_${providerId}`);
      if (cached) {
        cachedModels = JSON.parse(cached);
        const savedModel = localStorage.getItem("aiModel") || "";
        cachedSelectedModel = cachedModels.find(m => m.id === savedModel) ? savedModel : (cachedModels[0]?.id || "");
      }
    } catch {}
    set({ selectedProvider: providerId, availableModels: cachedModels, selectedModel: cachedSelectedModel });
    // Also fetch fresh models in the background
    setTimeout(() => get().fetchModels(), 0);
  },

  testConnection: async () => {
    set({ isTestingConnection: true, connectionStatus: { status: "idle", message: "" } });
    const state = get();
    const provider = state.providers[state.selectedProvider];
    const startTime = Date.now();
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: provider.id,
          apiKey: provider.apiKey,
          baseUrl: provider.baseUrl
        })
      });
      const data = await res.json();
      const endTime = Date.now();
      
      if (data.success) {
        set({ connectionStatus: { status: "success", message: "Connected Successfully", responseTime: endTime - startTime, lastTested: endTime } });
        get().fetchModels(); // Fetch models upon success
      } else {
        set({ connectionStatus: { status: "error", message: data.error || "Authentication Failed", lastTested: endTime } });
      }
    } catch (e: any) {
      set({ connectionStatus: { status: "error", message: "Network Error", lastTested: Date.now() } });
    } finally {
      set({ isTestingConnection: false });
    }
  },

  fetchModels: async () => {
    const state = get();
    const provider = state.providers[state.selectedProvider];
    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: provider.id,
          apiKey: provider.apiKey,
          baseUrl: provider.baseUrl
        })
      });
      const data = await res.json();
      if (data.success && data.models) {
        // Cache models per provider
        localStorage.setItem(`models_${provider.id}`, JSON.stringify(data.models));
        set({ availableModels: data.models });
        if (data.models.length > 0 && !data.models.find((m: any) => m.id === get().selectedModel)) {
          const firstModelId = data.models[0].id;
          localStorage.setItem("aiModel", firstModelId);
          set({ selectedModel: firstModelId });
        }
      }
    } catch (e) {
      console.error("Failed to fetch models");
    }
  },

  setSelectedModel: (modelId) => {
    localStorage.setItem("aiModel", modelId);
    set({ selectedModel: modelId });
  },

  addMessage: (message) => {
    const id = Math.random().toString(36).substring(7);
    set((state) => ({
      messages: [...state.messages, { ...message, id, timestamp: Date.now() }]
    }));
    return id;
  },
  updateMessage: (id, updates) => set((state) => ({
    messages: state.messages.map(m => m.id === id ? { ...m, ...updates } : m)
  })),

  clearMessages: () => set({ messages: [], appliedActions: new Set<string>() }),

  markActionApplied: (key) => set((state) => {
    const next = new Set(state.appliedActions);
    next.add(key);
    return { appliedActions: next };
  }),

  clearAppliedActions: () => set({ appliedActions: new Set<string>() })
}));
