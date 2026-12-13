import { useState } from 'react';
import { Globe2, Pencil, Plus, Trash2, Wrench, Zap } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { clsx } from '../lib/utils';
import { executeTool, safeToolName } from '../lib/tools';
import { Modal } from './Modal';
import type { PluginConfig, PluginParameter } from '../types';

const PRESETS: Array<{ label: string; plugin: Omit<PluginConfig, 'id' | 'createdAt'>; headers: string }> = [
  {
    label: 'Image generation (OpenAI)',
    plugin: {
      name: 'generate_image',
      description: 'Generate an image from a text prompt and return its URL. Use when the user asks for an image or illustration.',
      endpoint: 'https://api.openai.com/v1/images/generations',
      method: 'POST',
      headers: {},
      parameters: [
        { name: 'prompt', type: 'string', description: 'Detailed description of the image', required: true },
        { name: 'size', type: 'string', description: '1024x1024, 1024x1792, or 1792x1024', required: false },
      ],
      enabled: true,
    },
    headers: 'Authorization: Bearer YOUR_OPENAI_KEY',
  },
  {
    label: 'Web search (Tavily)',
    plugin: {
      name: 'tavily_search',
      description: 'Search the web for current information, news, and facts.',
      endpoint: 'https://api.tavily.com/search',
      method: 'POST',
      headers: {},
      parameters: [
        { name: 'api_key', type: 'string', description: 'Tavily API key', required: true },
        { name: 'query', type: 'string', description: 'Search query', required: true },
      ],
      enabled: true,
    },
    headers: 'Content-Type: application/json',
  },
];

const emptyPlugin = (): Omit<PluginConfig, 'id' | 'createdAt'> => ({
  name: '',
  description: '',
  endpoint: '',
  method: 'POST',
  headers: {},
  parameters: [],
  enabled: true,
});

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      className={clsx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-accent-500' : 'bg-ink-300 dark:bg-ink-700')}
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={label}
    >
      <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
    </button>
  );
}

export function Tools() {
  const t = useT();
  const plugins = useStore((s) => s.plugins);
  const addPlugin = useStore((s) => s.addPlugin);
  const updatePlugin = useStore((s) => s.updatePlugin);
  const deletePlugin = useStore((s) => s.deletePlugin);
  const toolSettings = useStore((s) => s.toolSettings);
  const updateToolSettings = useStore((s) => s.updateToolSettings);
  const [editing, setEditing] = useState<PluginConfig | 'new' | null>(null);
  const [draft, setDraft] = useState(emptyPlugin());
  const [headerText, setHeaderText] = useState('');
  const [testResult, setTestResult] = useState('');
  const [testing, setTesting] = useState(false);

  const openEdit = (p?: PluginConfig) => {
    setEditing(p ?? 'new');
    const base = p ? { ...p } : emptyPlugin();
    setDraft({ ...base, parameters: base.parameters.map((x) => ({ ...x })), headers: { ...base.headers } });
    setHeaderText(Object.entries(base.headers).map(([k, v]) => `${k}: ${v}`).join('\n'));
    setTestResult('');
  };

  const parseHeaders = (raw: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const line of raw.split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    return out;
  };

  const save = () => {
    if (!draft.name.trim() || !draft.endpoint.trim()) return;
    const payload = {
      ...draft,
      name: safeToolName(draft.name),
      description: draft.description.trim() || `Call ${draft.name.trim()}`,
      headers: parseHeaders(headerText),
      parameters: draft.parameters.filter((p) => p.name.trim()).map((p) => ({ ...p, name: safeToolName(p.name) })),
    };
    if (editing === 'new') addPlugin(payload);
    else if (editing) updatePlugin(editing.id, payload);
    setEditing(null);
  };

  const test = async () => {
    setTesting(true);
    setTestResult('');
    const sample: Record<string, unknown> = {};
    for (const p of draft.parameters) sample[safeToolName(p.name)] = p.type === 'number' ? 1 : p.type === 'boolean' ? true : 'test';
    const candidate: PluginConfig = {
      ...draft,
      id: editing === 'new' ? 'test' : (editing as PluginConfig).id,
      createdAt: 0,
      name: safeToolName(draft.name),
      headers: parseHeaders(headerText),
    };
    setTestResult(await executeTool(candidate.name, sample, [candidate], toolSettings));
    setTesting(false);
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setEditing('new');
    setDraft({ ...preset.plugin, parameters: preset.plugin.parameters.map((x) => ({ ...x })) });
    setHeaderText(preset.headers);
    setTestResult('');
  };

  const builtins = [
    {
      key: 'webSearch' as const,
      name: 'Web search',
      icon: <Globe2 size={16} />,
      description: 'Let the model look up current information.',
      checked: toolSettings.webSearch.enabled,
      set: (v: boolean) => updateToolSettings({ webSearch: { ...toolSettings.webSearch, enabled: v } }),
    },
    {
      key: 'calculator' as const,
      name: 'Calculator',
      icon: <Wrench size={16} />,
      description: 'Evaluate math expressions safely.',
      checked: toolSettings.calculator.enabled,
      set: (v: boolean) => updateToolSettings({ calculator: { enabled: v } }),
    },
    {
      key: 'currentTime' as const,
      name: 'Current time',
      icon: <Wrench size={16} />,
      description: 'Give the model the local date/time.',
      checked: toolSettings.currentTime.enabled,
      set: (v: boolean) => updateToolSettings({ currentTime: { enabled: v } }),
    },
  ];

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><Wrench size={20} className="text-accent-500" /> Tools &amp; plugins</h1>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Give models real capabilities. Everything runs in your browser or on endpoints you choose.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> Add plugin</button>
        </div>

        <h2 className="mb-3 text-sm font-semibold text-ink-500 dark:text-ink-400">Built-in tools</h2>
        <div className="space-y-3">
          {builtins.map((b) => (
            <div key={b.key} className="card flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-500/10 text-accent-500">{b.icon}</span>
              <div className="flex-1">
                <div className="font-semibold">{b.name}</div>
                <div className="text-xs text-ink-400">{b.description}</div>
              </div>
              <Toggle checked={b.checked} onChange={b.set} label={b.name} />
            </div>
          ))}
        </div>

        {toolSettings.webSearch.enabled && (
          <div className="card mt-3 space-y-4">
            <div className="text-sm font-semibold">Web search provider</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Provider</label>
                <select className="input" value={toolSettings.webSearch.provider} onChange={(e) => updateToolSettings({ webSearch: { ...toolSettings.webSearch, provider: e.target.value as typeof toolSettings.webSearch.provider } })}>
                  <option value="duckduckgo">DuckDuckGo (no key)</option>
                  <option value="tavily">Tavily</option>
                  <option value="brave">Brave Search</option>
                  <option value="custom">Custom endpoint</option>
                </select>
              </div>
              <div>
                <label className="label">Max results</label>
                <input type="number" min={1} max={10} className="input" value={toolSettings.webSearch.maxResults} onChange={(e) => updateToolSettings({ webSearch: { ...toolSettings.webSearch, maxResults: Number(e.target.value) } })} />
              </div>
            </div>
            {(toolSettings.webSearch.provider === 'tavily' || toolSettings.webSearch.provider === 'brave' || toolSettings.webSearch.provider === 'custom') && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">API key</label>
                  <input type="password" className="input" value={toolSettings.webSearch.apiKey} onChange={(e) => updateToolSettings({ webSearch: { ...toolSettings.webSearch, apiKey: e.target.value } })} />
                </div>
                {toolSettings.webSearch.provider === 'custom' && (
                  <div>
                    <label className="label">Endpoint (use {'{query}'})</label>
                    <input className="input" value={toolSettings.webSearch.endpoint} onChange={(e) => updateToolSettings({ webSearch: { ...toolSettings.webSearch, endpoint: e.target.value } })} />
                  </div>
                )}
              </div>
            )}
            <p className="text-xs text-ink-400">DuckDuckGo uses its instant-answer API; for full search results configure Tavily or Brave.</p>
          </div>
        )}

        <div className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-ink-500 dark:text-ink-400">Plugin presets</h2>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button key={preset.label} className="btn" onClick={() => applyPreset(preset)}><Plus size={14} /> {preset.label}</button>
            ))}
          </div>
        </div>

        <h2 className="mb-3 mt-8 text-sm font-semibold text-ink-500 dark:text-ink-400">Plugins ({plugins.length})</h2>
        {plugins.length === 0 ? (
          <div className="card text-center text-sm text-ink-400">No plugins yet. Add an HTTP endpoint to give models a custom tool.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {plugins.map((p) => (
              <div key={p.id} className="card flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">{p.name}</div>
                    <div className="mt-0.5 text-xs text-ink-400">{p.method} · {p.parameters.length} params</div>
                  </div>
                  <div className="flex gap-1">
                    <button className="icon-btn h-7 w-7" onClick={() => openEdit(p)}><Pencil size={13} /></button>
                    <button className="icon-btn h-7 w-7 text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deletePlugin(p.id); }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <p className="mt-2 flex-1 text-sm text-ink-500 dark:text-ink-400">{p.description}</p>
                <p className="mt-2 truncate font-mono text-[11px] text-ink-400">{p.endpoint}</p>
                <Toggle checked={p.enabled} onChange={(v) => updatePlugin(p.id, { enabled: v })} label={p.name} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add plugin' : `Edit ${draft.name}`}
        width="max-w-3xl"
        footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn" onClick={() => void test()} disabled={testing || !draft.endpoint}><Zap size={14} /> {testing ? t('testing') : t('test')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Tool name (no spaces)</label><input className="input font-mono" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="get_weather" /></div>
            <div>
              <label className="label">Method</label>
              <select className="input" value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value as 'GET' | 'POST' })}>
                <option value="POST">POST (JSON body)</option>
                <option value="GET">GET (query string)</option>
              </select>
            </div>
          </div>
          <div><label className="label">Description (tells the model when to use it)</label><input className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Get the current weather for a city" /></div>
          <div><label className="label">Endpoint URL (use {'{param}'} for path substitution)</label><input className="input font-mono text-xs" value={draft.endpoint} onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })} placeholder="https://api.example.com/weather/{city}" /></div>
          <div><label className="label">Headers (one per line: Name: value)</label><textarea className="input min-h-[70px] font-mono text-xs" value={headerText} onChange={(e) => setHeaderText(e.target.value)} placeholder="Authorization: Bearer …" /></div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="label mb-0">Parameters</label>
              <button className="btn px-2 py-1 text-xs" onClick={() => setDraft({ ...draft, parameters: [...draft.parameters, { name: '', type: 'string', description: '', required: true }] })}><Plus size={13} /> Add</button>
            </div>
            <div className="space-y-2">
              {draft.parameters.map((p: PluginParameter, i: number) => (
                <div key={i} className="grid grid-cols-[1fr_100px_1.4fr_70px_30px] items-center gap-2">
                  <input className="input px-2 py-1.5 text-xs" value={p.name} placeholder="city" onChange={(e) => { const next = [...draft.parameters]; next[i] = { ...p, name: e.target.value }; setDraft({ ...draft, parameters: next }); }} />
                  <select className="input px-1 py-1.5 text-xs" value={p.type} onChange={(e) => { const next = [...draft.parameters]; next[i] = { ...p, type: e.target.value as PluginParameter['type'] }; setDraft({ ...draft, parameters: next }); }}>
                    <option value="string">string</option><option value="number">number</option><option value="boolean">boolean</option>
                  </select>
                  <input className="input px-2 py-1.5 text-xs" value={p.description} placeholder="City name" onChange={(e) => { const next = [...draft.parameters]; next[i] = { ...p, description: e.target.value }; setDraft({ ...draft, parameters: next }); }} />
                  <label className="flex items-center gap-1 text-xs text-ink-500">
                    <input type="checkbox" checked={p.required} onChange={(e) => { const next = [...draft.parameters]; next[i] = { ...p, required: e.target.checked }; setDraft({ ...draft, parameters: next }); }} /> req
                  </label>
                  <button className="icon-btn text-red-500" onClick={() => setDraft({ ...draft, parameters: draft.parameters.filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
                </div>
              ))}
              {draft.parameters.length === 0 && <p className="text-xs text-ink-400">No parameters — the tool will be called with no arguments.</p>}
            </div>
          </div>

          {testResult && <pre className="scroll-thin max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-ink-50 p-3 text-xs dark:bg-ink-950">{testResult}</pre>}
        </div>
      </Modal>
    </main>
  );
}
