import { useRef, useState } from 'react';
import { Check, Download, Plus, Settings as SettingsIcon, Trash2, Upload, Zap } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { downloadText, clsx } from '../lib/utils';
import { Modal } from './Modal';
import { PROVIDER_PRESETS } from '../lib/providers';
import type { ModelConfig, ProviderType } from '../types';

type Tab = 'general' | 'models' | 'data';

const blankModel = (): Omit<ModelConfig, 'id'> => ({
  name: '',
  provider: 'openai',
  baseUrl: PROVIDER_PRESETS.openai.baseUrl,
  apiKey: '',
  modelId: PROVIDER_PRESETS.openai.modelId,
  headers: {},
  params: { temperature: 0.7, maxTokens: 2048, topP: 1, frequencyPenalty: 0, presencePenalty: 0 },
  vision: false,
  enabled: true,
});

async function testModel(model: ModelConfig): Promise<string> {
  const base = model.baseUrl.replace(/\/+$/, '');
  let url = '';
  const headers: Record<string, string> = {};
  if (model.provider === 'ollama') url = `${base}/api/tags`;
  else if (model.provider === 'anthropic') {
    url = `${base}/v1/models`;
    headers['x-api-key'] = model.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  } else if (model.provider === 'gemini') url = `${base}/models?key=${encodeURIComponent(model.apiKey)}`;
  else {
    url = `${base}/models`;
    if (model.apiKey) headers.Authorization = `Bearer ${model.apiKey}`;
  }
  const res = await fetch(url, { headers: { ...headers, ...model.headers } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return `${res.status} OK`;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      className={clsx('relative h-6 w-11 rounded-full transition-colors', checked ? 'bg-accent-500' : 'bg-ink-300 dark:bg-ink-700')}
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={label}
    >
      <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
    </button>
  );
}

export function Settings() {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const models = useStore((s) => s.models);
  const activeModelId = useStore((s) => s.activeModelId);
  const addModel = useStore((s) => s.addModel);
  const updateModel = useStore((s) => s.updateModel);
  const deleteModel = useStore((s) => s.deleteModel);
  const setActiveModel = useStore((s) => s.setActiveModel);
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const importChatgpt = useStore((s) => s.importChatgpt);
  const resetAll = useStore((s) => s.resetAll);
  const [tab, setTab] = useState<Tab>('general');
  const [editing, setEditing] = useState<ModelConfig | 'new' | null>(null);
  const [draft, setDraft] = useState<Omit<ModelConfig, 'id'>>(blankModel());
  const [testResult, setTestResult] = useState('');
  const [testing, setTesting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const chatgptRef = useRef<HTMLInputElement>(null);

  const openEdit = (m?: ModelConfig) => {
    setEditing(m ?? 'new');
    const base = m ? { ...m } : blankModel();
    setDraft({ ...base, params: { ...base.params }, headers: { ...base.headers } });
    setTestResult('');
  };

  const save = () => {
    if (!draft.name.trim() || !draft.modelId.trim()) return;
    if (editing === 'new') {
      const id = addModel({ ...draft, name: draft.name.trim() });
      setActiveModel(id);
    } else if (editing) updateModel(editing.id, { ...draft, name: draft.name.trim() });
    setEditing(null);
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const result = await testModel({ ...draft, id: editing === 'new' ? 'test' : (editing as ModelConfig).id });
      setTestResult(`✓ ${result}`);
    } catch (error) {
      setTestResult(`✗ ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-6 flex items-center gap-2 text-xl font-semibold"><SettingsIcon size={20} className="text-accent-500" /> {t('settings')}</h1>
        <div className="mb-5 flex gap-1 rounded-xl bg-ink-100 p-1 dark:bg-ink-900">
          {(['general', 'models', 'data'] as Tab[]).map((x) => (
            <button key={x} className={clsx('flex-1 rounded-lg px-3 py-2 text-sm font-medium capitalize', tab === x ? 'bg-white shadow dark:bg-ink-700' : 'text-ink-500')} onClick={() => setTab(x)}>
              {t(x)}
            </button>
          ))}
        </div>

        {tab === 'general' && (
          <div className="card space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">{t('theme')}</label>
                <select className="input" value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as typeof settings.theme })}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>
              <div>
                <label className="label">{t('language')}</label>
                <select className="input" value={settings.language} onChange={(e) => updateSettings({ language: e.target.value as typeof settings.language })}>
                  <option value="en">English</option>
                  <option value="vi">Tiếng Việt</option>
                  <option value="zh">中文</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">{t('fontSize')}: {settings.fontSize}px</label>
              <input type="range" min={12} max={20} value={settings.fontSize} className="w-full accent-accent-500" onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })} />
            </div>
            {([
              ['showTimestamps', 'Show message timestamps'],
              ['enterToSend', 'Enter to send (Shift+Enter for newline)'],
              ['soundOnComplete', 'Sound when reply finishes'],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between border-t border-ink-100 pt-4 dark:border-ink-800">
                <span className="text-sm">{label}</span>
                <Toggle checked={settings[key] as boolean} onChange={(v) => updateSettings({ [key]: v } as Partial<typeof settings>)} label={label} />
              </div>
            ))}
          </div>
        )}

        {tab === 'models' && (
          <div>
            <div className="mb-3 flex justify-end"><button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> {t('addModel')}</button></div>
            <div className="space-y-3">
              {models.map((m) => (
                <div key={m.id} className={clsx('card flex items-center gap-3', activeModelId === m.id && 'border-accent-500')}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{m.name}</span>
                      <span className="chip">{m.provider}</span>
                      {activeModelId === m.id && <span className="chip text-accent-600 dark:text-accent-400"><Check size={11} /> Active</span>}
                    </div>
                    <p className="mt-1 truncate text-xs text-ink-400">{m.modelId} · {m.baseUrl}</p>
                  </div>
                  <Toggle checked={m.enabled} onChange={(v) => updateModel(m.id, { enabled: v })} label={t('enabled')} />
                  <button className="btn px-2 py-1.5 text-xs" onClick={() => setActiveModel(m.id)}>Use</button>
                  <button className="btn px-2 py-1.5 text-xs" onClick={() => openEdit(m)}>{t('edit')}</button>
                  <button className="icon-btn text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteModel(m.id); }}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-ink-400">API keys are stored locally in your browser (IndexedDB) and are only sent to the endpoint you configure. There is no license server and no telemetry.</p>
          </div>
        )}

        {tab === 'data' && (
          <div className="card space-y-4">
            <p className="text-sm text-ink-500 dark:text-ink-400">All chats, prompts, characters and settings live on this device. Export a backup to move them elsewhere.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => downloadText(`openmind-backup-${new Date().toISOString().slice(0, 10)}.json`, exportData())}><Download size={15} /> {t('exportData')}</button>
              <button className="btn" onClick={() => importRef.current?.click()}><Upload size={15} /> {t('importData')}</button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    importData(await file.text());
                    window.alert('Backup imported.');
                  } catch {
                    window.alert(t('importFail'));
                  }
                  e.target.value = '';
                }}
              />
              <button className="btn text-red-500" onClick={() => { if (window.confirm('Reset everything? This cannot be undone.')) resetAll(); }}><Trash2 size={15} /> Reset all</button>
            </div>
            <div className="border-t border-ink-100 pt-4 dark:border-ink-800">
              <p className="mb-2 text-sm text-ink-500 dark:text-ink-400">Migrate from ChatGPT: choose the <code className="rounded bg-ink-100 px-1 dark:bg-ink-800">conversations.json</code> file from your ChatGPT data export.</p>
              <button className="btn" onClick={() => chatgptRef.current?.click()}><Upload size={15} /> Import ChatGPT export</button>
              <input
                ref={chatgptRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const count = importChatgpt(await file.text());
                    window.alert(`Imported ${count} conversations.`);
                  } catch (error) {
                    window.alert(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
                  }
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('addModel') : `${t('edit')} ${draft.name}`}
        footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">{t('modelName')}</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div>
              <label className="label">{t('provider')}</label>
              <select
                className="input"
                value={draft.provider}
                onChange={(e) => {
                  const provider = e.target.value as ProviderType;
                  const preset = PROVIDER_PRESETS[provider];
                  setDraft({ ...draft, provider, baseUrl: preset.baseUrl, modelId: preset.modelId, apiKey: provider === 'ollama' || provider === 'custom' ? '' : draft.apiKey });
                }}
              >
                {Object.entries(PROVIDER_PRESETS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">{t('baseUrl')}</label><input className="input font-mono text-xs" value={draft.baseUrl} onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })} /></div>
            <div><label className="label">{t('modelId')}</label><input className="input font-mono text-xs" value={draft.modelId} onChange={(e) => setDraft({ ...draft, modelId: e.target.value })} /></div>
          </div>
          <div><label className="label">{t('apiKey')}</label><input type="password" className="input font-mono text-xs" value={draft.apiKey} onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {([
              ['temperature', t('temperature'), 0, 2, 0.1],
              ['maxTokens', t('maxTokens'), 128, 8192, 128],
              ['topP', t('topP'), 0, 1, 0.05],
              ['frequencyPenalty', t('frequencyPenalty'), -2, 2, 0.1],
              ['presencePenalty', t('presencePenalty'), -2, 2, 0.1],
            ] as const).map(([key, label, min, max, step]) => (
              <div key={key}>
                <label className="label text-[10px]">{label}</label>
                <input type="number" className="input px-2 py-1.5 text-xs" min={min} max={max} step={step} value={draft.params[key]} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, [key]: Number(e.target.value) } })} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-lg bg-ink-50 p-3 dark:bg-ink-950">
            <span className="text-sm">{t('vision')}</span>
            <Toggle checked={draft.vision} onChange={(v) => setDraft({ ...draft, vision: v })} label={t('vision')} />
          </div>
          <div className="flex items-center gap-3">
            <button className="btn" onClick={() => void runTest()} disabled={testing || !draft.baseUrl}>
              <Zap size={14} /> {testing ? t('testing') : t('test')}
            </button>
            {testResult && <span className={clsx('text-sm', testResult.startsWith('✓') ? 'text-green-500' : 'text-red-500')}>{testResult}</span>}
          </div>
        </div>
      </Modal>
    </main>
  );
}
