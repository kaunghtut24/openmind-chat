import { useMemo, useState } from 'react';
import { BookOpen, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useStore, makeMessage } from '../store/useStore';
import { useT } from '../lib/i18n';
import { interpolate, templateVars } from '../lib/utils';
import { Modal } from './Modal';
import type { Prompt } from '../types';

const emptyPrompt = () => ({ title: '', content: '', tags: [] as string[] });

export function PromptLibrary() {
  const t = useT();
  const prompts = useStore((s) => s.prompts);
  const addPrompt = useStore((s) => s.addPrompt);
  const updatePrompt = useStore((s) => s.updatePrompt);
  const deletePrompt = useStore((s) => s.deletePrompt);
  const createChat = useStore((s) => s.createChat);
  const addMessage = useStore((s) => s.addMessage);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Prompt | 'new' | null>(null);
  const [draft, setDraft] = useState(emptyPrompt());
  const [using, setUsing] = useState<Prompt | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  const filtered = useMemo(
    () => prompts.filter((p) => `${p.title} ${p.content} ${p.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())),
    [prompts, query],
  );

  const openEdit = (p?: Prompt) => {
    setEditing(p ?? 'new');
    setDraft(p ? { title: p.title, content: p.content, tags: [...p.tags] } : emptyPrompt());
  };

  const save = () => {
    if (!draft.title.trim() || !draft.content.trim()) return;
    if (editing === 'new') addPrompt({ ...draft, title: draft.title.trim(), content: draft.content.trim() });
    else if (editing) updatePrompt(editing.id, { ...draft, title: draft.title.trim(), content: draft.content.trim() });
    setEditing(null);
  };

  const startChat = () => {
    if (!using) return;
    const rendered = interpolate(using.content, values);
    const id = createChat();
    addMessage(id, makeMessage('user', rendered));
    setUsing(null);
    setValues({});
    // The chat view handles sending through a synthetic event below.
    setTimeout(() => window.dispatchEvent(new CustomEvent('openmind:send', { detail: { chatId: id } })), 50);
  };

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><BookOpen size={20} className="text-accent-500" /> {t('prompts')}</h1>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Reusable prompts with {'{{variable}}'} support.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> {t('addPrompt')}</button>
        </div>

        <div className="relative mb-5">
          <Search size={15} className="absolute left-3 top-2.5 text-ink-400" />
          <input className="input pl-9" placeholder={t('searchChats')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {filtered.length === 0 ? (
          <div className="card text-center text-sm text-ink-400">{t('noResults')}</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((p) => (
              <div key={p.id} className="card flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{p.title}</h3>
                  <div className="flex shrink-0 gap-1">
                    <button className="icon-btn h-7 w-7" onClick={() => openEdit(p)}><Pencil size={13} /></button>
                    <button className="icon-btn h-7 w-7 text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deletePrompt(p.id); }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <p className="mt-2 flex-1 whitespace-pre-wrap text-sm text-ink-600 dark:text-ink-300">{p.content.slice(0, 180)}{p.content.length > 180 ? '…' : ''}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {p.tags.map((tag) => <span key={tag} className="chip">{tag}</span>)}
                  {templateVars(p.content).map((v) => <span key={v} className="chip text-accent-600 dark:text-accent-400">{`{{${v}}}`}</span>)}
                </div>
                <button className="btn mt-3 w-full" onClick={() => { setUsing(p); setValues(Object.fromEntries(templateVars(p.content).map((v) => [v, '']))); }}>
                  <Send size={14} /> {templateVars(p.content).length ? t('fillAndUse') : t('usePrompt')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? t('addPrompt') : t('edit')} footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
        <div className="space-y-4">
          <div><label className="label">{t('title')}</label><input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
          <div><label className="label">{t('content')}</label><textarea className="input min-h-[180px] font-mono text-xs" value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} placeholder="Summarize {{topic}} in {{count}} bullets…" /></div>
          <div><label className="label">{t('tags')} (comma separated)</label><input className="input" value={draft.tags.join(', ')} onChange={(e) => setDraft({ ...draft, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></div>
        </div>
      </Modal>

      <Modal open={!!using} onClose={() => setUsing(null)} title={using?.title ?? ''} footer={<button className="btn btn-primary" onClick={startChat}><Send size={14} /> {t('newChat')}</button>}>
        {using && (
          <div className="space-y-3">
            <pre className="whitespace-pre-wrap rounded-lg bg-ink-50 p-3 text-sm dark:bg-ink-950">{using.content}</pre>
            {templateVars(using.content).length > 0 && (
              <div>
                <div className="label">{t('variables')}</div>
                {templateVars(using.content).map((v) => (
                  <div key={v} className="mb-2">
                    <label className="text-xs text-ink-500">{v}</label>
                    <input className="input" value={values[v] ?? ''} onChange={(e) => setValues({ ...values, [v]: e.target.value })} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}
