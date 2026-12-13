import type { PluginConfig, ToolSettings } from '../types';

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

const BUILTINS: Record<string, { description: string; parameters: Record<string, unknown> }> = {
  web_search: {
    description: 'Search the web for current information. Use for news, recent events, prices, or facts you are unsure about.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', description: 'The search query' } },
      required: ['query'],
    },
  },
  calculator: {
    description: 'Evaluate a mathematical expression. Supports + - * / ^ parentheses and sqrt, abs, round, min, max.',
    parameters: {
      type: 'object',
      properties: { expression: { type: 'string', description: 'Expression, e.g. (12*4)/3' } },
      required: ['expression'],
    },
  },
  current_time: {
    description: 'Get the current date and time in the user’s timezone.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
};

export function safeToolName(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'tool';
}

function pluginDefinition(plugin: PluginConfig): ToolDefinition {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const p of plugin.parameters) {
    properties[safeToolName(p.name)] = {
      type: p.type,
      description: p.description || p.name,
    };
    if (p.required) required.push(safeToolName(p.name));
  }
  return {
    type: 'function',
    function: {
      name: safeToolName(plugin.name),
      description: plugin.description || `Call ${plugin.name}`,
      parameters: { type: 'object', properties, required },
    },
  };
}

/** `selectedPluginIds` is the agent's whitelist; empty means all enabled plugins. */
export function buildToolDefinitions(
  plugins: PluginConfig[],
  toolSettings: ToolSettings,
  selectedPluginIds: string[] = [],
): ToolDefinition[] {
  const defs: ToolDefinition[] = [];
  if (toolSettings.webSearch.enabled) defs.push({ type: 'function', function: { name: 'web_search', ...BUILTINS.web_search } });
  if (toolSettings.calculator.enabled) defs.push({ type: 'function', function: { name: 'calculator', ...BUILTINS.calculator } });
  if (toolSettings.currentTime.enabled) defs.push({ type: 'function', function: { name: 'current_time', ...BUILTINS.current_time } });
  const chosen = selectedPluginIds.length
    ? plugins.filter((p) => selectedPluginIds.includes(p.id))
    : plugins.filter((p) => p.enabled);
  for (const p of chosen) defs.push(pluginDefinition(p));
  return defs;
}

function truncate(text: string, limit = 6000): string {
  return text.length > limit ? `${text.slice(0, limit)}\n… [truncated]` : text;
}

async function readResponse(response: Response): Promise<string> {
  const raw = await response.text();
  try {
    return truncate(JSON.stringify(JSON.parse(raw), null, 2));
  } catch {
    return truncate(raw);
  }
}

// ---------- Web search ----------

function extractDuckDuckGo(json: any): string {
  const items: string[] = [];
  if (json.AbstractText) items.push(`${json.Heading ?? 'Result'}: ${json.AbstractText}${json.AbstractURL ? ` (${json.AbstractURL})` : ''}`);
  for (const topic of json.RelatedTopics ?? []) {
    if (topic.Text) items.push(`${topic.Text}${topic.FirstURL ? ` (${topic.FirstURL})` : ''}`);
    for (const inner of topic.Topics ?? []) if (inner.Text) items.push(`${inner.Text}${inner.FirstURL ? ` (${inner.FirstURL})` : ''}`);
  }
  if (json.Answer) items.push(String(json.Answer));
  return items.join('\n');
}

async function webSearch(query: string, settings: ToolSettings['webSearch']): Promise<string> {
  if (!query?.trim()) return 'Error: empty search query.';
  const q = query.trim();
  const n = Math.max(1, Math.min(10, settings.maxResults || 5));

  if (settings.provider === 'duckduckgo') {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`DuckDuckGo ${res.status}`);
    const text = extractDuckDuckGo(await res.json());
    return truncate(text || `No instant-answer results for "${q}". Try a more specific query or configure Tavily/Brave in Tools settings.`);
  }

  if (settings.provider === 'tavily') {
    if (!settings.apiKey) return 'Error: set a Tavily API key in Tools settings.';
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: settings.apiKey, query: q, max_results: n, search_depth: 'basic' }),
    });
    if (!res.ok) throw new Error(`Tavily ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    return truncate((json.results ?? []).map((r: any) => `${r.title} — ${r.url}\n${r.content}`).join('\n\n') || 'No results.');
  }

  if (settings.provider === 'brave') {
    if (!settings.apiKey) return 'Error: set a Brave Search API key in Tools settings.';
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${n}`;
    const res = await fetch(url, { headers: { 'X-Subscription-Token': settings.apiKey, Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Brave ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    return truncate((json.web?.results ?? []).map((r: any) => `${r.title} — ${r.url}\n${r.description ?? ''}`).join('\n\n') || 'No results.');
  }

  if (!settings.endpoint) return 'Error: set a custom search endpoint in Tools settings.';
  const url = settings.endpoint.replace('{query}', encodeURIComponent(q));
  const res = await fetch(url, settings.apiKey ? { headers: { Authorization: `Bearer ${settings.apiKey}` } } : undefined);
  if (!res.ok) throw new Error(`Search endpoint ${res.status}`);
  return await readResponse(res);
}

// ---------- Calculator (small safe parser, no eval) ----------

class CalcError extends Error {}

function calculate(expression: string): string {
  const src = expression.replace(/[×]/g, '*').replace(/[÷]/g, '/').replace(/\s+/g, '');
  if (!src) throw new CalcError('Empty expression.');
  let pos = 0;

  const peek = () => src[pos];
  const take = () => src[pos++];
  const skip = () => { while (pos < src.length && /[\s]/.test(src[pos])) pos++; };

  function parsePrimary(): number {
    skip();
    const ch = peek();
    if (ch === '(') {
      take();
      const value = parseAddSub();
      skip();
      if (take() !== ')') throw new CalcError('Missing closing parenthesis.');
      return value;
    }
    if (ch === '-') { take(); return -parsePrimary(); }
    if (ch === '+') { take(); return parsePrimary(); }
    const match = src.slice(pos).match(/^(\d+(\.\d+)?|\.\d+)/);
    if (match) {
      pos += match[0].length;
      return Number(match[0]);
    }
    const nameMatch = src.slice(pos).match(/^[a-zA-Z]+/);
    if (nameMatch) {
      const name = nameMatch[0].toLowerCase();
      pos += name.length;
      skip();
      let args: number[] = [];
      if (peek() === '(') {
        take();
        args = [];
        if (peek() !== ')') {
          do { args.push(parseAddSub()); skip(); } while (peek() === ',' && (take(), true));
        }
        if (take() !== ')') throw new CalcError('Missing closing parenthesis.');
      }
      switch (name) {
        case 'sqrt': return Math.sqrt(args[0]);
        case 'abs': return Math.abs(args[0]);
        case 'round': return Math.round(args[0]);
        case 'floor': return Math.floor(args[0]);
        case 'ceil': return Math.ceil(args[0]);
        case 'min': return Math.min(...args);
        case 'max': return Math.max(...args);
        case 'pow': return Math.pow(args[0], args[1]);
        case 'pi': return Math.PI;
        case 'e': return Math.E;
        default: throw new CalcError(`Unknown function "${name}".`);
      }
    }
    throw new CalcError(`Unexpected character "${ch ?? ''}".`);
  }

  function parsePower(): number {
    const base = parsePrimary();
    skip();
    if (peek() === '^') { take(); return Math.pow(base, parsePower()); }
    return base;
  }
  function parseMulDiv(): number {
    let value = parsePower();
    while (true) {
      skip();
      const ch = peek();
      if (ch === '*') { take(); value *= parsePower(); }
      else if (ch === '/') { take(); const d = parsePower(); if (d === 0) throw new CalcError('Division by zero.'); value /= d; }
      else return value;
    }
  }
  function parseAddSub(): number {
    let value = parseMulDiv();
    while (true) {
      skip();
      const ch = peek();
      if (ch === '+') { take(); value += parseMulDiv(); }
      else if (ch === '-') { take(); value -= parseMulDiv(); }
      else return value;
    }
  }

  const result = parseAddSub();
  if (pos < src.length) throw new CalcError(`Unexpected trailing input "${src.slice(pos)}".`);
  if (!Number.isFinite(result)) throw new CalcError('Result is not finite.');
  return String(Number(result.toPrecision(12)));
}

// ---------- Plugin HTTP call ----------

async function callPlugin(plugin: PluginConfig, args: Record<string, unknown>): Promise<string> {
  const values: Record<string, string> = {};
  for (const p of plugin.parameters) {
    const raw = args[safeToolName(p.name)] ?? args[p.name];
    if (p.required && (raw === undefined || raw === null || raw === '')) throw new Error(`Missing required parameter "${p.name}".`);
    if (raw !== undefined) values[p.name] = typeof raw === 'string' ? raw : JSON.stringify(raw);
  }

  let url = plugin.endpoint.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(values[key] ?? ''));
  const options: RequestInit = { method: plugin.method, headers: { ...plugin.headers } };

  if (plugin.method === 'GET') {
    const query = new URLSearchParams(values).toString();
    if (query) url += `${url.includes('?') ? '&' : '?'}${query}`;
  } else {
    (options.headers as Record<string, string>)['Content-Type'] ??= 'application/json';
    options.body = JSON.stringify(values);
  }

  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${plugin.name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return await readResponse(res);
}

// ---------- Public executor ----------

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  plugins: PluginConfig[],
  toolSettings: ToolSettings,
): Promise<string> {
  try {
    switch (name) {
      case 'web_search':
        return await webSearch(String(args.query ?? ''), toolSettings.webSearch);
      case 'calculator':
        return calculate(String(args.expression ?? ''));
      case 'current_time': {
        const now = new Date();
        return `Local: ${now.toLocaleString()}\nISO: ${now.toISOString()}\nTimezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
      }
      default: {
        const plugin = plugins.find((p) => safeToolName(p.name) === name);
        if (!plugin) return `Error: unknown tool "${name}".`;
        return await callPlugin(plugin, args);
      }
    }
  } catch (error) {
    return `Tool error: ${error instanceof Error ? error.message : String(error)}`;
  }
}
