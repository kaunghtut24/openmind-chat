import type { ModelConfig, ToolCall, ToolResult } from '../types';
import type { ToolDefinition } from './tools';
import { uid } from './utils';

export interface WireMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  text: string;
  images: string[];
  toolCalls?: ToolCall[];
  toolResult?: ToolResult;
}

export interface StreamRequest {
  model: ModelConfig;
  system?: string;
  messages: WireMessage[];
  tools?: ToolDefinition[];
  signal?: AbortSignal;
  onToken: (text: string) => void;
}

export interface StreamResult {
  text: string;
  toolCalls: ToolCall[];
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function splitDataUrl(dataUrl: string): { mime: string; data: string } {
  const [head, data] = dataUrl.split(',');
  const mime = head?.match(/data:([^;]+)/)?.[1] ?? 'image/png';
  return { mime, data: data ?? '' };
}

function authHeaders(model: ModelConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...model.headers };
  if (model.apiKey && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${model.apiKey}`;
  return headers;
}

async function ensureOk(response: Response): Promise<void> {
  if (response.ok) return;
  let detail = '';
  try { detail = (await response.text()).slice(0, 600); } catch { detail = response.statusText; }
  throw new Error(`${response.status} ${response.statusText}${detail ? ` — ${detail}` : ''}`);
}

async function readSSE(response: Response, onData: (payload: string) => void): Promise<void> {
  if (!response.body) throw new Error('Streaming is not supported in this browser.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload && payload !== '[DONE]') onData(payload);
    }
  }
}

async function readJSONL(response: Response, onObject: (obj: any) => void): Promise<void> {
  if (!response.body) throw new Error('Streaming is not supported in this browser.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onObject(JSON.parse(line)); } catch { /* ignore partial lines */ }
    }
  }
}

function openAIContent(msg: WireMessage): string | Array<Record<string, unknown>> {
  if (!msg.images.length) return msg.text;
  const parts: Array<Record<string, unknown>> = [{ type: 'text', text: msg.text }];
  for (const image of msg.images) parts.push({ type: 'image_url', image_url: { url: image } });
  return parts;
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

// ---------------- OpenAI-compatible / custom ----------------

async function streamOpenAI(req: StreamRequest): Promise<StreamResult> {
  const { model, system, messages, tools, signal, onToken } = req;
  const bodyMessages: Array<Record<string, unknown>> = [];
  if (system) bodyMessages.push({ role: 'system', content: system });
  for (const msg of messages) {
    if (msg.role === 'tool' && msg.toolResult) {
      bodyMessages.push({ role: 'tool', tool_call_id: msg.toolResult.id, content: msg.toolResult.content });
    } else if (msg.role === 'assistant' && msg.toolCalls?.length) {
      bodyMessages.push({
        role: 'assistant',
        content: msg.text || '',
        tool_calls: msg.toolCalls.map((tc) => ({ id: tc.id, type: 'function', function: { name: tc.name, arguments: tc.arguments } })),
      });
    } else {
      bodyMessages.push({ role: msg.role, content: openAIContent(msg) });
    }
  }

  const response = await fetch(joinUrl(model.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: authHeaders(model),
    signal,
    body: JSON.stringify({
      model: model.modelId,
      messages: bodyMessages,
      stream: true,
      temperature: model.params.temperature,
      max_tokens: model.params.maxTokens || undefined,
      top_p: model.params.topP,
      frequency_penalty: model.params.frequencyPenalty,
      presence_penalty: model.params.presencePenalty,
      ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
    }),
  });
  await ensureOk(response);

  const partials = new Map<number, { id: string; name: string; args: string }>();
  let text = '';
  await readSSE(response, (payload) => {
    let json: any;
    try { json = JSON.parse(payload); } catch { return; }
    const delta = json.choices?.[0]?.delta;
    if (typeof delta?.content === 'string' && delta.content) {
      text += delta.content;
      onToken(delta.content);
    }
    for (const call of delta?.tool_calls ?? []) {
      const current = partials.get(call.index) ?? { id: '', name: '', args: '' };
      if (call.id) current.id = call.id;
      if (call.function?.name) current.name += call.function.name;
      if (call.function?.arguments) current.args += call.function.arguments;
      partials.set(call.index, current);
    }
  });

  return {
    text,
    toolCalls: Array.from(partials.values()).map((c) => ({ id: c.id || uid('call_'), name: c.name, arguments: c.args || '{}' })),
  };
}

// ---------------- Anthropic ----------------

function anthropicContent(msg: WireMessage): string | Array<Record<string, unknown>> {
  if (!msg.images.length) return msg.text;
  const parts: Array<Record<string, unknown>> = [];
  for (const image of msg.images) {
    const { mime, data } = splitDataUrl(image);
    parts.push({ type: 'image', source: { type: 'base64', media_type: mime, data } });
  }
  if (msg.text) parts.push({ type: 'text', text: msg.text });
  return parts;
}

async function streamAnthropic(req: StreamRequest): Promise<StreamResult> {
  const { model, system, messages, tools, signal, onToken } = req;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': model.apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
    ...model.headers,
  };
  const bodyMessages: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'tool' && msg.toolResult) {
      bodyMessages.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: msg.toolResult.id, content: msg.toolResult.content }],
      });
    } else if (msg.role === 'assistant' && msg.toolCalls?.length) {
      const content: Array<Record<string, unknown>> = [];
      if (msg.text) content.push({ type: 'text', text: msg.text });
      for (const tc of msg.toolCalls) content.push({ type: 'tool_use', id: tc.id, name: tc.name, input: parseArgs(tc.arguments) });
      bodyMessages.push({ role: 'assistant', content });
    } else {
      bodyMessages.push({ role: msg.role, content: anthropicContent(msg) });
    }
  }

  const response = await fetch(joinUrl(model.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: model.modelId,
      max_tokens: model.params.maxTokens || 4096,
      stream: true,
      ...(system ? { system } : {}),
      messages: bodyMessages,
      temperature: model.params.temperature,
      top_p: model.params.topP,
      ...(tools?.length
        ? { tools: tools.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters })) }
        : {}),
    }),
  });
  await ensureOk(response);

  const blocks = new Map<number, { id: string; name: string; args: string }>();
  let text = '';
  await readSSE(response, (payload) => {
    let json: any;
    try { json = JSON.parse(payload); } catch { return; }
    if (json.type === 'error') throw new Error(json.error?.message ?? 'Anthropic stream error');
    if (json.type === 'content_block_start' && json.content_block?.type === 'tool_use') {
      blocks.set(json.index, { id: json.content_block.id, name: json.content_block.name, args: '' });
    }
    if (json.type === 'content_block_delta') {
      if (json.delta?.type === 'text_delta' && json.delta.text) {
        text += json.delta.text;
        onToken(json.delta.text);
      }
      if (json.delta?.type === 'input_json_delta') {
        const current = blocks.get(json.index) ?? { id: uid('call_'), name: '', args: '' };
        current.args += json.delta.partial_json ?? '';
        blocks.set(json.index, current);
      }
    }
  });

  return {
    text,
    toolCalls: Array.from(blocks.values()).filter((b) => b.name).map((b) => ({ id: b.id || uid('call_'), name: b.name, arguments: b.args || '{}' })),
  };
}

// ---------------- Gemini ----------------

async function streamGemini(req: StreamRequest): Promise<StreamResult> {
  const { model, system, messages, tools, signal, onToken } = req;
  const contents: Array<Record<string, unknown>> = [];
  for (const msg of messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'tool' && msg.toolResult) {
      contents.push({
        role: 'user',
        parts: [{ function_response: { name: msg.toolResult.name, response: { result: msg.toolResult.content } } }],
      });
    } else if (msg.role === 'assistant' && msg.toolCalls?.length) {
      const parts: Array<Record<string, unknown>> = [];
      if (msg.text) parts.push({ text: msg.text });
      for (const tc of msg.toolCalls) parts.push({ function_call: { name: tc.name, args: parseArgs(tc.arguments) } });
      contents.push({ role: 'model', parts });
    } else {
      const parts: Array<Record<string, unknown>> = [];
      if (msg.text) parts.push({ text: msg.text });
      for (const image of msg.images) {
        const { mime, data } = splitDataUrl(image);
        parts.push({ inline_data: { mime_type: mime, data } });
      }
      contents.push({ role: msg.role === 'assistant' ? 'model' : 'user', parts });
    }
  }

  const key = model.apiKey ? `?alt=sse&key=${encodeURIComponent(model.apiKey)}` : '?alt=sse';
  const response = await fetch(`${joinUrl(model.baseUrl, `models/${model.modelId}:streamGenerateContent`)}${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...model.headers },
    signal,
    body: JSON.stringify({
      contents,
      ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}),
      generationConfig: {
        temperature: model.params.temperature,
        maxOutputTokens: model.params.maxTokens || undefined,
        topP: model.params.topP,
      },
      ...(tools?.length ? { tools: [{ function_declarations: tools.map((t) => ({ name: t.function.name, description: t.function.description, parameters: t.function.parameters })) }] } : {}),
    }),
  });
  await ensureOk(response);

  const toolCalls: ToolCall[] = [];
  let text = '';
  await readSSE(response, (payload) => {
    let json: any;
    try { json = JSON.parse(payload); } catch { return; }
    for (const part of json.candidates?.[0]?.content?.parts ?? []) {
      if (typeof part.text === 'string' && part.text) {
        text += part.text;
        onToken(part.text);
      }
      if (part.functionCall) {
        toolCalls.push({
          id: uid('call_'),
          name: part.functionCall.name,
          arguments: JSON.stringify(part.functionCall.args ?? {}),
        });
      }
    }
  });

  return { text, toolCalls };
}

// ---------------- Ollama ----------------

async function streamOllama(req: StreamRequest): Promise<StreamResult> {
  const { model, system, messages, tools, signal, onToken } = req;
  const bodyMessages: Array<Record<string, unknown>> = [];
  if (system) bodyMessages.unshift({ role: 'system', content: system, images: [] });
  for (const msg of messages) {
    if (msg.role === 'system') continue;
    if (msg.role === 'tool' && msg.toolResult) {
      bodyMessages.push({ role: 'tool', content: msg.toolResult.content, tool_name: msg.toolResult.name });
    } else if (msg.role === 'assistant' && msg.toolCalls?.length) {
      bodyMessages.push({
        role: 'assistant',
        content: msg.text,
        tool_calls: msg.toolCalls.map((tc) => ({ function: { name: tc.name, arguments: parseArgs(tc.arguments) } })),
      });
    } else {
      bodyMessages.push({
        role: msg.role,
        content: msg.text,
        ...(msg.images.length ? { images: msg.images.map((img) => splitDataUrl(img).data) } : {}),
      });
    }
  }

  const response = await fetch(joinUrl(model.baseUrl, '/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...model.headers },
    signal,
    body: JSON.stringify({
      model: model.modelId,
      messages: bodyMessages,
      stream: true,
      options: {
        temperature: model.params.temperature,
        num_predict: model.params.maxTokens || undefined,
        top_p: model.params.topP,
      },
      ...(tools?.length ? { tools } : {}),
    }),
  });
  await ensureOk(response);

  const toolCalls: ToolCall[] = [];
  let text = '';
  await readJSONL(response, (obj) => {
    const content = obj.message?.content;
    if (typeof content === 'string' && content) {
      text += content;
      onToken(content);
    }
    for (const call of obj.message?.tool_calls ?? []) {
      const fn = call.function ?? {};
      toolCalls.push({
        id: uid('call_'),
        name: fn.name ?? '',
        arguments: typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments ?? {}),
      });
    }
  });

  return { text, toolCalls };
}

export async function streamChat(req: StreamRequest): Promise<StreamResult> {
  switch (req.model.provider) {
    case 'anthropic': return streamAnthropic(req);
    case 'gemini': return streamGemini(req);
    case 'ollama': return streamOllama(req);
    case 'openai':
    case 'custom':
    default: return streamOpenAI(req);
  }
}

export const PROVIDER_PRESETS: Record<string, { baseUrl: string; modelId: string; label: string }> = {
  openai: { baseUrl: 'https://api.openai.com/v1', modelId: 'gpt-4o-mini', label: 'OpenAI / compatible' },
  anthropic: { baseUrl: 'https://api.anthropic.com', modelId: 'claude-3-5-sonnet-latest', label: 'Anthropic Claude' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', modelId: 'gemini-1.5-flash', label: 'Google Gemini' },
  ollama: { baseUrl: 'http://localhost:11434', modelId: 'llama3.2', label: 'Ollama / LocalAI' },
  custom: { baseUrl: 'http://localhost:8000/v1', modelId: 'local-model', label: 'Custom endpoint' },
};
