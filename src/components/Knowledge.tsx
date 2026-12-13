import { useMemo, useState } from 'react';
import { BookMarked, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { Modal } from './Modal';
import type { Knowledge as KnowledgeItem } from '../types';

const empty = () => ({ name: '', description: '', content: '', tags: [] as string[] });

export function Knowledge() {
  const t = useT();
  const items = useStore((s) => s.knowledge);
  const addKnowledge = useStore((s) => s.addKnowledge);
  const updateKnowledge = useStore((s) => s.updateKnowledge);
  const deleteKnowledge = useStore((s) => s.deleteKnowledge);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<KnowledgeItem | 'new' | null>(null);
  const [draft, setDraft] = useState(empty());

  const filtered = useMemo(
    () => items.filter((k) => `${k.name} ${k.description} ${k.content} ${k.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())),
    [items, query],
  );

  const openEdit = (item?: KnowledgeItem) => {
    setEditing(item ?? 'new');
    setDraft(item ? { name: item.name, description: item.description, content: item.content, tags: [...item.tags] } : empty());
  };

  const save = () => {
    if (!draft.name.trim() || !draft.content.trim()) return;
    const payload = { ...draft, name: draft.name.trim() };
    if (editing === 'new') addKnowledge(payload);
    else if (editing) updateKnowledge(editing.id, payload);
    setEditing(null);
  };

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold"><BookMarked size={20} className="text-accent-500" /> Knowledge</h1>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Reusable notes and documents. Attach them to a chat or agent to add context.</p>
          </div>
          <button className="btn btn-primary" onClick={() => openEdit()}><Plus size={16} /> Add knowledge</button>
        </div>

        <div className="relative mb-5">
          <Search size={15} className="absolute left-3 top-2.5 text-ink-400" />
          <input className="input pl-9" placeholder="Search knowledge…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {filtered.length === 0 ? (
          <div className="card text-center text-sm text-ink-400">{t('noResults')}</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((item) => (
              <div key={item.id} className="card flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{item.name}</h3>
                  <div className="flex gap-1">
                    <button className="icon-btn h-7 w-7" onClick={() => openEdit(item)}><Pencil size={13} /></button>
                    <button className="icon-btn h-7 w-7 text-red-500" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteKnowledge(item.id); }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <p className="mt-1 text-xs text-ink-400">{item.description || `${item.content.length} characters`}</p>
                <p className="mt-2 flex-1 whitespace-pre-wrap text-sm text-ink-600 dark:text-ink-300">{item.content.slice(0, 160)}{item.content.length > 160 ? '…' : ''}</p>
                <div className="mt-3 flex flex-wrap gap-1">{item.tags.map((tag) => <span key={tag} className="chip">{tag}</span>)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add knowledge' : t('edit')} footer={<><button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
        <div className="space-y-4">
          <div><label className="label">Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
          <div><label className="label">Description</label><input className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
          <div><label className="label">Content</label><textarea className="input min-h-[220px]" value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} /></div>
          <div><label className="label">Tags (comma separated)</label><input className="input" value={draft.tags.join(', ')} onChange={(e) => setDraft({ ...draft, tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></div>
        </div>
      </Modal>
    </main>
  );
}
