import { useState } from 'react';
import { Bot, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useStore, makeMessage } from '../store/useStore';
import { useT } from '../lib/i18n';
import { Modal } from './Modal';
import type { Character } from '../types';

const emptyCharacter = () => ({ name: '', description: '', systemPrompt: '', emoji: '🤖' });

const suggestions = [
  { emoji: '🧑‍🏫', name: 'Patient Teacher', description: 'Explains things step by step.', systemPrompt: 'You are a patient teacher. Explain concepts simply, use examples, and check understanding.' },
  { emoji: '🧑‍💻', name: 'Senior Engineer', description: 'Reviews code and suggests fixes.', systemPrompt: 'You are a senior software engineer. Give concise, practical code reviews and prefer simple solutions.' },
  { emoji: '✍️', name: 'Creative Writer', description: 'Helps with stories and prose.', systemPrompt: 'You are a creative writing partner. Offer vivid, original prose and constructive feedback.' },
];

export function Characters() {
  const t = useT();
  const characters = useStore((s) => s.characters);
  const addCharacter = useStore((s) => s.addCharacter);
  const updateCharacter = useStore((s) => s.updateCharacter);
  const deleteCharacter = useStore((s) => s.deleteCharacter);
  const createChat = useStore((s) => s.createChat);
  const addMessage = useStore((s) => s.addMessage);
  const [editing, setEditing] = useState<Character | 'new' | null>(null);
  const [draft, setDraft] = useState(emptyCharacter());

  const openEdit = (c?: Character) => {
    setEditing(c ?? 'new');
    setDraft(c ? { name: c.name, description: c.description, systemPrompt: c.systemPrompt, emoji: c.emoji } : emptyCharacter());
  };

  const save = () => {
    if (!draft.name.trim() || !draft.systemPrompt.trim()) return;
    if (editing === 'new') addCharacter({ ...draft, name: draft.name.trim() });
    else if (editing) updateCharacter(editing.id, { ...draft, name: draft.name.trim() });
    setEditing(null);
  };

  const chatWith = (c: Character) => {
    const id = createChat(c);
    addMessage(id, makeMessage('user', `Hi ${c.name}!`));
    setTimeout(() => window.dispatchEvent(new CustomEvent('openmind:send', { detail: { chatId: id } })), 50);
  };

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><Bot size={20} className="text-accent-500" /> {t('characters')}</h1>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Give any model a personality with a reusable system prompt.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> {t('addCharacter')}</button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((c) => (
            <div key={c.id} className="card flex flex-col">
              <div className="flex items-start justify-between">
                <span className="text-2xl">{c.emoji}</span>
                <div className="flex gap-1">
                  <button className="icon-btn h-7 w-7" onClick={() => openEdit(c)}><Pencil size={13} /></button>
                  <button className="icon-btn h-7 w-7 text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteCharacter(c.id); }}><Trash2 size={13} /></button>
                </div>
              </div>
              <h3 className="mt-2 font-semibold">{c.name}</h3>
              <p className="mt-1 flex-1 text-sm text-ink-500 dark:text-ink-400">{c.description}</p>
              <button className="btn mt-3 w-full" onClick={() => chatWith(c)}><Sparkles size={14} /> {t('chatWith')} {c.name}</button>
            </div>
          ))}
          {characters.length === 0 && (
            <div className="col-span-full card text-center text-sm text-ink-400">No characters yet. Add one or try a preset below.</div>
          )}
        </div>

        <div className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-ink-500 dark:text-ink-400">Presets</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions.map((s) => (
              <button key={s.name} className="card text-left hover:border-accent-500" onClick={() => addCharacter({ ...s })}>
                <span className="text-2xl">{s.emoji}</span>
                <p className="mt-2 font-semibold">{s.name}</p>
                <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{s.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? t('addCharacter') : t('edit')} footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-[80px_1fr] gap-3">
            <div><label className="label">Emoji</label><input className="input text-center text-xl" value={draft.emoji} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} /></div>
            <div><label className="label">{t('title')}</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
          </div>
          <div><label className="label">{t('description')}</label><input className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
          <div><label className="label">{t('systemPrompt')}</label><textarea className="input min-h-[160px]" value={draft.systemPrompt} onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })} /></div>
        </div>
      </Modal>
    </main>
  );
}
