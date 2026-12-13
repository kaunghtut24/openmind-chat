import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { del, get, set as idbSet } from 'idb-keyval';
import type {
  Agent,
  Attachment,
  Character,
  Chat,
  Folder,
  Knowledge,
  Message,
  ModelConfig,
  PluginConfig,
  Prompt,
  Role,
  Settings,
  ToolSettings,
  ViewName,
} from '../types';
import { uid } from '../lib/utils';
import { parseChatgptExport } from '../lib/importChat';

const idbStorage = {
  getItem: async (name: string): Promise<string | null> => (await get<string>(name)) ?? null,
  setItem: async (name: string, value: string): Promise<void> => {
    await idbSet(name, value);
  },
  removeItem: async (name: string): Promise<void> => {
    await del(name);
  },
};

function defaultParams() {
  return { temperature: 0.7, maxTokens: 2048, topP: 1, frequencyPenalty: 0, presencePenalty: 0 };
}

export const DEFAULT_MODELS: ModelConfig[] = [
  {
    id: 'model_openai',
    name: 'GPT-4o mini',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    modelId: 'gpt-4o-mini',
    headers: {},
    params: defaultParams(),
    vision: true,
    enabled: true,
  },
  {
    id: 'model_ollama',
    name: 'Local (Ollama)',
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    apiKey: '',
    modelId: 'llama3.2',
    headers: {},
    params: defaultParams(),
    vision: false,
    enabled: true,
  },
];

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  webSearch: {
    enabled: false,
    provider: 'duckduckgo',
    apiKey: '',
    endpoint: '',
    maxResults: 5,
  },
  calculator: { enabled: true },
  currentTime: { enabled: true },
};

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  language: 'en',
  fontSize: 15,
  showTimestamps: false,
  enterToSend: true,
  soundOnComplete: false,
};

function newChat(character?: Character, systemPrompt?: string, modelId?: string, agent?: Agent): Chat {
  const now = Date.now();
  return {
    id: uid('chat_'),
    title: 'New conversation',
    messages: [],
    tags: [],
    pinned: false,
    characterId: character?.id,
    systemPrompt: agent ? buildAgentSystemPrompt(agent) : (character?.systemPrompt ?? systemPrompt),
    modelId: agent?.modelId ?? modelId,
    agentId: agent?.id,
    knowledgeIds: agent?.knowledgeIds ? [...agent.knowledgeIds] : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildAgentSystemPrompt(agent: Agent): string {
  const parts = [agent.systemPrompt.trim()];
  if (agent.knowledge.trim()) parts.push(`Knowledge base:\n${agent.knowledge.trim()}`);
  parts.push('You have access to the tools listed in the request. Use them whenever they help answer accurately.');
  return parts.filter(Boolean).join('\n\n');
}

interface AppState {
  chats: Chat[];
  folders: Folder[];
  prompts: Prompt[];
  characters: Character[];
  plugins: PluginConfig[];
  agents: Agent[];
  knowledge: Knowledge[];
  memory: string[];
  toolSettings: ToolSettings;
  models: ModelConfig[];
  settings: Settings;
  activeChatId: string | null;
  activeModelId: string;
  view: ViewName;
  sidebarOpen: boolean;
  search: string;

  createChat: (character?: Character, systemPrompt?: string, agent?: Agent) => string;
  selectChat: (id: string | null) => void;
  deleteChat: (id: string) => void;
  renameChat: (id: string, title: string) => void;
  patchChat: (id: string, patch: Partial<Chat>) => void;
  togglePin: (id: string) => void;
  forkChat: (id: string, upToMessageId?: string) => string | null;
  addMessage: (chatId: string, message: Message) => void;
  patchMessage: (chatId: string, messageId: string, patch: Partial<Message>) => void;
  clearMessages: (chatId: string) => void;

  addFolder: (name: string) => void;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;

  addPrompt: (prompt: Omit<Prompt, 'id' | 'createdAt'>) => void;
  updatePrompt: (id: string, patch: Partial<Prompt>) => void;
  deletePrompt: (id: string) => void;

  addCharacter: (character: Omit<Character, 'id' | 'createdAt'>) => void;
  updateCharacter: (id: string, patch: Partial<Character>) => void;
  deleteCharacter: (id: string) => void;

  addPlugin: (plugin: Omit<PluginConfig, 'id' | 'createdAt'>) => void;
  updatePlugin: (id: string, patch: Partial<PluginConfig>) => void;
  deletePlugin: (id: string) => void;

  addAgent: (agent: Omit<Agent, 'id' | 'createdAt'>) => void;
  updateAgent: (id: string, patch: Partial<Agent>) => void;
  deleteAgent: (id: string) => void;

  addKnowledge: (item: Omit<Knowledge, 'id' | 'createdAt'>) => void;
  updateKnowledge: (id: string, patch: Partial<Knowledge>) => void;
  deleteKnowledge: (id: string) => void;

  addMemory: (fact: string) => void;
  removeMemory: (index: number) => void;

  updateToolSettings: (patch: Partial<ToolSettings>) => void;
  importChatgpt: (raw: string) => number;

  addModel: (model: Omit<ModelConfig, 'id'>) => string;
  updateModel: (id: string, patch: Partial<ModelConfig>) => void;
  deleteModel: (id: string) => void;
  setActiveModel: (id: string) => void;

  updateSettings: (patch: Partial<Settings>) => void;
  setView: (view: ViewName) => void;
  setSidebarOpen: (open: boolean) => void;
  setSearch: (search: string) => void;
  importData: (raw: string) => void;
  exportData: () => string;
  resetAll: () => void;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      chats: [],
      folders: [],
      prompts: [],
      characters: [],
      plugins: [],
      agents: [],
      knowledge: [],
      memory: [],
      toolSettings: DEFAULT_TOOL_SETTINGS,
      models: DEFAULT_MODELS,
      settings: DEFAULT_SETTINGS,
      activeChatId: null,
      activeModelId: 'model_openai',
      view: 'chat',
      sidebarOpen: true,
      search: '',

      createChat: (character, systemPrompt, agent) => {
        const chat = newChat(character, systemPrompt, get().activeModelId, agent);
        set((s) => ({ chats: [chat, ...s.chats], activeChatId: chat.id, view: 'chat' }));
        return chat.id;
      },
      selectChat: (id) => set({ activeChatId: id, view: 'chat' }),
      deleteChat: (id) =>
        set((s) => ({
          chats: s.chats.filter((c) => c.id !== id),
          activeChatId: s.activeChatId === id ? null : s.activeChatId,
        })),
      renameChat: (id, title) =>
        set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c)) })),
      patchChat: (id, patch) =>
        set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c)) })),
      togglePin: (id) => set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)) })),
      forkChat: (id, upToMessageId) => {
        const source = get().chats.find((c) => c.id === id);
        if (!source) return null;
        const idx = upToMessageId ? source.messages.findIndex((m) => m.id === upToMessageId) : source.messages.length - 1;
        const fork: Chat = {
          ...source,
          id: uid('chat_'),
          title: `${source.title} (fork)`,
          messages: source.messages.slice(0, idx + 1).map((m) => ({ ...m, id: uid('msg_') })),
          pinned: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        set((s) => ({ chats: [fork, ...s.chats], activeChatId: fork.id, view: 'chat' }));
        return fork.id;
      },
      addMessage: (chatId, message) =>
        set((s) => ({
          chats: s.chats.map((c) => {
            if (c.id !== chatId) return c;
            const isFirstUser = c.messages.length === 0 && message.role === 'user';
            return {
              ...c,
              title: isFirstUser ? message.content.replace(/\s+/g, ' ').slice(0, 42) || 'New conversation' : c.title,
              messages: [...c.messages, message],
              updatedAt: Date.now(),
            };
          }),
        })),
      patchMessage: (chatId, messageId, patch) =>
        set((s) => ({
          chats: s.chats.map((c) =>
            c.id === chatId ? { ...c, messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)) } : c,
          ),
        })),
      clearMessages: (chatId) => set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, messages: [], title: 'New conversation' } : c)) })),

      addFolder: (name) =>
        set((s) => ({ folders: [...s.folders, { id: uid('folder_'), name, createdAt: Date.now() }] })),
      renameFolder: (id, name) => set((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)) })),
      deleteFolder: (id) =>
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          chats: s.chats.map((c) => (c.folderId === id ? { ...c, folderId: undefined } : c)),
        })),

      addPrompt: (prompt) =>
        set((s) => ({ prompts: [{ ...prompt, id: uid('prompt_'), createdAt: Date.now() }, ...s.prompts] })),
      updatePrompt: (id, patch) => set((s) => ({ prompts: s.prompts.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      deletePrompt: (id) => set((s) => ({ prompts: s.prompts.filter((p) => p.id !== id) })),

      addCharacter: (character) =>
        set((s) => ({ characters: [{ ...character, id: uid('char_'), createdAt: Date.now() }, ...s.characters] })),
      updateCharacter: (id, patch) =>
        set((s) => ({ characters: s.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      deleteCharacter: (id) => set((s) => ({ characters: s.characters.filter((c) => c.id !== id) })),

      addPlugin: (plugin) =>
        set((s) => ({ plugins: [{ ...plugin, id: uid('plugin_'), createdAt: Date.now() }, ...s.plugins] })),
      updatePlugin: (id, patch) => set((s) => ({ plugins: s.plugins.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      deletePlugin: (id) =>
        set((s) => ({
          plugins: s.plugins.filter((p) => p.id !== id),
          agents: s.agents.map((a) => ({ ...a, pluginIds: a.pluginIds.filter((pid) => pid !== id) })),
        })),

      addAgent: (agent) =>
        set((s) => ({ agents: [{ ...agent, id: uid('agent_'), createdAt: Date.now() }, ...s.agents] })),
      updateAgent: (id, patch) => set((s) => ({ agents: s.agents.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      deleteAgent: (id) =>
        set((s) => ({
          agents: s.agents.filter((a) => a.id !== id),
          chats: s.chats.map((c) => (c.agentId === id ? { ...c, agentId: undefined } : c)),
        })),
      addKnowledge: (item) =>
        set((s) => ({ knowledge: [{ ...item, id: uid('knowledge_'), createdAt: Date.now() }, ...s.knowledge] })),
      updateKnowledge: (id, patch) => set((s) => ({ knowledge: s.knowledge.map((k) => (k.id === id ? { ...k, ...patch } : k)) })),
      deleteKnowledge: (id) =>
        set((s) => ({
          knowledge: s.knowledge.filter((k) => k.id !== id),
          chats: s.chats.map((c) => ({ ...c, knowledgeIds: c.knowledgeIds?.filter((x) => x !== id) })),
          agents: s.agents.map((a) => ({ ...a, knowledgeIds: a.knowledgeIds?.filter((x) => x !== id) })),
        })),

      addMemory: (fact) => {
        const clean = fact.trim();
        if (!clean) return;
        set((s) => ({ memory: s.memory.includes(clean) ? s.memory : [...s.memory, clean] }));
      },
      removeMemory: (index) => set((s) => ({ memory: s.memory.filter((_, i) => i !== index) })),

      updateToolSettings: (patch) => set((s) => ({ toolSettings: { ...s.toolSettings, ...patch } })),

      importChatgpt: (raw) => {
        const imported = parseChatgptExport(raw);
        if (!imported.length) throw new Error('No conversations found in export');
        const now = Date.now();
        const chats: Chat[] = imported.map((item) => ({
          id: uid('chat_'),
          title: item.title,
          messages: item.messages.map((m) => ({ id: uid('msg_'), role: m.role, content: m.content, createdAt: m.createdAt })),
          tags: ['imported'],
          pinned: false,
          modelId: get().activeModelId,
          createdAt: now,
          updatedAt: now,
        }));
        set((s) => ({ chats: [...chats, ...s.chats], activeChatId: chats[0].id, view: 'chat' }));
        return chats.length;
      },

      addModel: (model) => {
        const id = uid('model_');
        set((s) => ({ models: [...s.models, { ...model, id }] }));
        return id;
      },
      updateModel: (id, patch) => set((s) => ({ models: s.models.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      deleteModel: (id) =>
        set((s) => ({
          models: s.models.filter((m) => m.id !== id),
          activeModelId: s.activeModelId === id ? (s.models.find((m) => m.id !== id)?.id ?? '') : s.activeModelId,
        })),
      setActiveModel: (id) =>
        set((s) => ({
          activeModelId: id,
          chats: s.chats.map((c) => (c.id === s.activeChatId ? { ...c, modelId: id } : c)),
        })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setView: (view) => set({ view }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setSearch: (search) => set({ search }),

      importData: (raw) => {
        const data = JSON.parse(raw) as Partial<AppState>;
        if (!data || !Array.isArray(data.chats)) throw new Error('Invalid backup file');
        set({
          chats: data.chats,
          folders: data.folders ?? [],
          prompts: data.prompts ?? [],
          characters: data.characters ?? [],
          plugins: data.plugins ?? [],
          agents: data.agents ?? [],
          knowledge: data.knowledge ?? [],
          memory: data.memory ?? [],
          toolSettings: { ...DEFAULT_TOOL_SETTINGS, ...data.toolSettings },
          models: data.models ?? DEFAULT_MODELS,
          settings: { ...DEFAULT_SETTINGS, ...data.settings },
          activeChatId: data.chats[0]?.id ?? null,
          activeModelId: data.activeModelId ?? data.models?.[0]?.id ?? 'model_openai',
        });
      },
      exportData: () => {
        const s = get();
        return JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            chats: s.chats,
            folders: s.folders,
            prompts: s.prompts,
            characters: s.characters,
            plugins: s.plugins,
            agents: s.agents,
            knowledge: s.knowledge,
            memory: s.memory,
            toolSettings: s.toolSettings,
            models: s.models,
            settings: s.settings,
            activeModelId: s.activeModelId,
          },
          null,
          2,
        );
      },
      resetAll: () =>
        set({
          chats: [],
          folders: [],
          prompts: [],
          characters: [],
          plugins: [],
          agents: [],
          knowledge: [],
          memory: [],
          toolSettings: DEFAULT_TOOL_SETTINGS,
          models: DEFAULT_MODELS,
          settings: DEFAULT_SETTINGS,
          activeChatId: null,
          activeModelId: 'model_openai',
        }),
    }),
    {
      name: 'openmind-chat-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({
        chats: s.chats,
        folders: s.folders,
        prompts: s.prompts,
        characters: s.characters,
        plugins: s.plugins,
        agents: s.agents,
        knowledge: s.knowledge,
        memory: s.memory,
        toolSettings: s.toolSettings,
        models: s.models,
        settings: s.settings,
        activeChatId: s.activeChatId,
        activeModelId: s.activeModelId,
        sidebarOpen: s.sidebarOpen,
      }),
    },
  ),
);

export function makeMessage(role: Role, content: string, extra?: Partial<Message>): Message {
  return { id: uid('msg_'), role, content, createdAt: Date.now(), ...extra };
}

export function emptyAttachments(): Attachment[] {
  return [];
}
