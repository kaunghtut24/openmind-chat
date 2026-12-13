import { useState } from 'react';
import { Bot, Pencil, Plus, Sparkles, Trash2, Wrench } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { clsx } from '../lib/utils';
import { Modal } from './Modal';
import type { Agent, BuiltinToolName } from '../types';

const emptyAgent = (): Omit<Agent, 'id' | 'createdAt'> => ({
  name: '',
  emoji: '🤖',
  description: '',
  systemPrompt: '',
  knowledge: '',
  modelId: undefined,
  pluginIds: [],
  tools: ['web_search', 'calculator', 'current_time'],
  starterPrompts: [],
});

const BUILTIN_LABELS: Array<{ key: BuiltinToolName; label: string }> = [
  { key: 'web_search', label: 'Web search' },
  { key: 'calculator', label: 'Calculator' },
  { key: 'current_time', label: 'Current time' },
];

export function Agents() {
  const t = useT();
  const agents = useStore((s) => s.agents);
  const addAgent = useStore((s) => s.addAgent);
  const updateAgent = useStore((s) => s.updateAgent);
  const deleteAgent = useStore((s) => s.deleteAgent);
  const plugins = useStore((s) => s.plugins);
  const knowledge = useStore((s) => s.knowledge);
  const models = useStore((s) => s.models);
  const createChat = useStore((s) => s.createChat);
  const [editing, setEditing] = useState<Agent | 'new' | null>(null);
  const [draft, setDraft] = useState(emptyAgent());
  const [starterText, setStarterText] = useState('');

  const openEdit = (a?: Agent) => {
    setEditing(a ?? 'new');
    setDraft(a ? { ...a } : emptyAgent());
    setStarterText(a?.starterPrompts.join('\n') ?? '');
  };

  const save = () => {
    if (!draft.name.trim() || !draft.systemPrompt.trim()) return;
    const payload = {
      ...draft,
      name: draft.name.trim(),
      starterPrompts: starterText.split('\n').map((s) => s.trim()).filter(Boolean),
      modelId: draft.modelId || undefined,
    };
    if (editing === 'new') addAgent(payload);
    else if (editing) updateAgent(editing.id, payload);
    setEditing(null);
  };

  const toggleBuiltin = (key: BuiltinToolName) =>
    setDraft((d) => ({ ...d, tools: d.tools.includes(key) ? d.tools.filter((x) => x !== key) : [...d.tools, key] }));

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><Bot size={20} className="text-accent-500" /> AI agents</h1>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Bundle instructions, a model, knowledge, and tools into a reusable agent.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> Create agent</button>
        </div>

        {agents.length === 0 ? (
          <div className="card text-center text-sm text-ink-400">No agents yet. Create one to get started.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {agents.map((a) => (
              <div key={a.id} className="card flex flex-col">
                <div className="flex items-start justify-between">
                  <span className="text-2xl">{a.emoji}</span>
                  <div className="flex gap-1">
                    <button className="icon-btn h-7 w-7" onClick={() => openEdit(a)}><Pencil size={13} /></button>
                    <button className="icon-btn h-7 w-7 text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteAgent(a.id); }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <h3 className="mt-2 font-semibold">{a.name}</h3>
                <p className="mt-1 flex-1 text-sm text-ink-500 dark:text-ink-400">{a.description}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {a.tools.map((tool) => <span key={tool} className="chip"><Wrench size={10} /> {tool}</span>)}
                  {a.pluginIds.map((id) => {
                    const p = plugins.find((x) => x.id === id);
                    return p ? <span key={id} className="chip">{p.name}</span> : null;
                  })}
                  {a.modelId && <span className="chip">{models.find((m) => m.id === a.modelId)?.name ?? 'model'}</span>}
                </div>
                <button className="btn mt-3 w-full" onClick={() => createChat(undefined, undefined, a)}><Sparkles size={14} /> Chat with {a.name}</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Create agent' : `Edit ${draft.name}`}
        width="max-w-3xl"
        footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-[80px_1fr] gap-3">
            <div><label className="label">Emoji</label><input className="input text-center text-xl" value={draft.emoji} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} /></div>
            <div><label className="label">Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
          </div>
          <div><label className="label">Description</label><input className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
          <div>
            <label className="label">Instructions (system prompt)</label>
            <textarea className="input min-h-[160px]" value={draft.systemPrompt} onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })} placeholder="You are a research assistant. Always cite sources…" />
          </div>
          <div>
            <label className="label">Knowledge (plain text added to instructions)</label>
            <textarea className="input min-h-[100px]" value={draft.knowledge} onChange={(e) => setDraft({ ...draft, knowledge: e.target.value })} placeholder="Paste reference notes, policies, or FAQs here." />
          </div>
          <div>
            <label className="label">Model override</label>
            <select className="input" value={draft.modelId ?? ''} onChange={(e) => setDraft({ ...draft, modelId: e.target.value || undefined })}>
              <option value="">Use active model</option>
              {models.filter((m) => m.enabled).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Allowed built-in tools</label>
            <div className="flex flex-wrap gap-2">
              {BUILTIN_LABELS.map((b) => (
                <button
                  key={b.key}
                  className={clsx('chip cursor-pointer px-3 py-1.5', draft.tools.includes(b.key) ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400' : '')}
                  onClick={() => toggleBuiltin(b.key)}
                >
                  {draft.tools.includes(b.key) ? '✓ ' : ''}{b.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Allowed plugins</label>
            {plugins.length === 0 ? (
              <p className="text-xs text-ink-400">No plugins configured. Add one in Tools &amp; plugins.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {plugins.map((p) => (
                  <button
                    key={p.id}
                    className={clsx('chip cursor-pointer px-3 py-1.5', draft.pluginIds.includes(p.id) ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400' : '')}
                    onClick={() => setDraft((d) => ({ ...d, pluginIds: d.pluginIds.includes(p.id) ? d.pluginIds.filter((x) => x !== p.id) : [...d.pluginIds, p.id] }))}
                  >
                    {draft.pluginIds.includes(p.id) ? '✓ ' : ''}{p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="label">Knowledge</label>
            {knowledge.length === 0 ? (
              <p className="text-xs text-ink-400">No knowledge entries yet. Add them in the Knowledge page.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {knowledge.map((k) => (
                  <button
                    key={k.id}
                    className={clsx('chip cursor-pointer px-3 py-1.5', draft.knowledgeIds?.includes(k.id) ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400' : '')}
                    onClick={() => setDraft((d) => ({
                      ...d,
                      knowledgeIds: d.knowledgeIds?.includes(k.id)
                        ? d.knowledgeIds.filter((x) => x !== k.id)
                        : [...(d.knowledgeIds ?? []), k.id],
                    }))}
                  >
                    {draft.knowledgeIds?.includes(k.id) ? '✓ ' : ''}{k.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="label">Starter prompts (one per line)</label>
            <textarea className="input min-h-[80px]" value={starterText} onChange={(e) => setStarterText(e.target.value)} placeholder="Summarize the latest news&#10;Help me write a report" />
          </div>
        </div>
      </Modal>
    </main>
  );
}
