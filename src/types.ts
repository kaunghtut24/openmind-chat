export type ProviderType = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'custom';

export type Role = 'system' | 'user' | 'assistant' | 'tool';

/** OpenAI-style function call, used by all provider adapters. */
export interface ToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface ToolResult {
  id: string;
  name: string;
  content: string;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Base64 data URL, used for images and small files. */
  dataUrl?: string;
  /** Plain text extracted from documents, injected into the prompt. */
  text?: string;
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  model?: string;
  attachments?: Attachment[];
  error?: boolean;
  toolCalls?: ToolCall[];
  toolResult?: ToolResult;
}

export interface Chat {
  id: string;
  title: string;
  messages: Message[];
  folderId?: string;
  tags: string[];
  pinned: boolean;
  characterId?: string;
  systemPrompt?: string;
  modelId?: string;
  agentId?: string;
  knowledgeIds?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface Prompt {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: number;
}

export interface Character {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  emoji: string;
  createdAt: number;
}

export interface ModelParams {
  temperature: number;
  maxTokens: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
}

export interface ModelConfig {
  id: string;
  name: string;
  provider: ProviderType;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  headers: Record<string, string>;
  params: ModelParams;
  vision: boolean;
  enabled: boolean;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'vi' | 'zh';
  fontSize: number;
  showTimestamps: boolean;
  enterToSend: boolean;
  soundOnComplete: boolean;
}

export interface PluginParameter {
  name: string;
  type: 'string' | 'number' | 'boolean';
  description: string;
  required: boolean;
}

/** A user-defined function the model can call. Exposed as an OpenAI-style tool. */
export interface PluginConfig {
  id: string;
  name: string;
  description: string;
  endpoint: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  parameters: PluginParameter[];
  enabled: boolean;
  createdAt: number;
}

export type BuiltinToolName = 'web_search' | 'calculator' | 'current_time';

export interface ToolSettings {
  webSearch: {
    enabled: boolean;
    provider: 'duckduckgo' | 'tavily' | 'brave' | 'custom';
    apiKey: string;
    endpoint: string;
    maxResults: number;
  };
  calculator: { enabled: boolean };
  currentTime: { enabled: boolean };
}

/** A reusable assistant configuration: instructions + model + allowed tools. */
export interface Agent {
  id: string;
  name: string;
  emoji: string;
  description: string;
  systemPrompt: string;
  knowledge: string;
  modelId?: string;
  pluginIds: string[];
  tools: BuiltinToolName[];
  knowledgeIds?: string[];
  starterPrompts: string[];
  createdAt: number;
}

/** Reusable text knowledge that can be attached to chats and agents. */
export interface Knowledge {
  id: string;
  name: string;
  description: string;
  content: string;
  tags: string[];
  createdAt: number;
}

export type ViewName = 'chat' | 'prompts' | 'characters' | 'tools' | 'agents' | 'knowledge' | 'memory' | 'settings';
