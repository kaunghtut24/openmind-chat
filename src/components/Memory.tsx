import { useState } from 'react';
import { Brain, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';

export function Memory() {
  const t = useT();
  const memory = useStore((s) => s.memory);
  const addMemory = useStore((s) => s.addMemory);
  const removeMemory = useStore((s) => s.removeMemory);
  const [draft, setDraft] = useState('');

  return (
    <main className="scroll-thin flex-1 overflow-y-auto bg-white px-6 py-8 dark:bg-ink-950">
      <div className="mx-auto max-w-3xl">
        <h1 className="flex items-center gap-2 text-xl font-semibold"><Brain size={20} className="text-accent-500" /> Memory</h1>
        <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
          Facts the model should remember about you. They are added to every conversation as context — stored locally, never synced.
        </p>

        <div className="card mt-6">
          <div className="flex gap-2">
            <input
              className="input"
              value={draft}
              placeholder="e.g. I prefer concise answers with code examples"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  addMemory(draft);
                  setDraft('');
                }
              }}
            />
            <button className="btn btn-primary shrink-0" disabled={!draft.trim()} onClick={() => { addMemory(draft); setDraft(''); }}>
              <Plus size={15} /> Add
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {memory.length === 0 ? (
            <div className="card text-center text-sm text-ink-400">No memories saved yet.</div>
          ) : (
            memory.map((fact, index) => (
              <div key={`${fact}-${index}`} className="card flex items-start gap-3">
                <span className="chip shrink-0">{index + 1}</span>
                <span className="flex-1 text-sm">{fact}</span>
                <button className="icon-btn h-7 w-7 shrink-0 text-red-500" onClick={() => removeMemory(index)} aria-label={t('delete')}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
