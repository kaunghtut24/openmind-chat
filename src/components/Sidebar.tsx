import { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Bot,
  Brain,
  ChevronsLeft,
  Ellipsis,
  Folder as FolderIcon,
  FolderPlus,
  GitFork,
  MessageSquare,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Pencil,
  Wrench,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { clsx, groupChats } from '../lib/utils';
import type { Chat } from '../types';

function ChatRow({ chat }: { chat: Chat }) {
  const t = useT();
  const active = useStore((s) => s.activeChatId === chat.id);
  const folders = useStore((s) => s.folders);
  const selectChat = useStore((s) => s.selectChat);
  const renameChat = useStore((s) => s.renameChat);
  const togglePin = useStore((s) => s.togglePin);
  const deleteChat = useStore((s) => s.deleteChat);
  const forkChat = useStore((s) => s.forkChat);
  const patchChat = useStore((s) => s.patchChat);
  const [menu, setMenu] = useState(false);

  const folder = folders.find((f) => f.id === chat.folderId);

  return (
    <div className="group relative">
      <button
        onClick={() => selectChat(chat.id)}
        className={clsx(
          'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
          active
            ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400'
            : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800/70',
        )}
      >
        <MessageSquare size={15} className="shrink-0 opacity-70" />
        <span className="min-w-0 flex-1 truncate">{chat.title}</span>
        {chat.pinned && <Pin size={12} className="shrink-0 opacity-60" />}
      </button>
      <button
        className="absolute right-1 top-1.5 hidden rounded p-1 text-ink-400 hover:bg-ink-200 group-hover:block dark:hover:bg-ink-700"
        onClick={() => setMenu((m) => !m)}
        aria-label="Chat options"
      >
        <Ellipsis size={15} />
      </button>
      {menu && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
          <div className="absolute right-1 top-9 z-20 w-48 rounded-xl border border-ink-200 bg-white p-1.5 text-sm shadow-xl dark:border-ink-700 dark:bg-ink-800">
            <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-100 dark:hover:bg-ink-700" onClick={() => { togglePin(chat.id); setMenu(false); }}>
              <Pin size={14} /> {chat.pinned ? t('unpin') : t('pin')}
            </button>
            <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-100 dark:hover:bg-ink-700" onClick={() => { const name = window.prompt(t('rename'), chat.title); if (name?.trim()) renameChat(chat.id, name.trim()); setMenu(false); }}>
              <Pencil size={14} /> {t('rename')}
            </button>
            <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-ink-100 dark:hover:bg-ink-700" onClick={() => { forkChat(chat.id); setMenu(false); }}>
              <GitFork size={14} /> {t('fork')}
            </button>
            <div className="px-2 pt-1.5 text-[11px] uppercase tracking-wide text-ink-400">{t('folder')}</div>
            <select
              className="input mt-1 py-1 text-xs"
              value={chat.folderId ?? ''}
              onChange={(e) => { patchChat(chat.id, { folderId: e.target.value || undefined }); setMenu(false); }}
            >
              <option value="">{t('noFolder')}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <button className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-red-500 hover:bg-red-500/10" onClick={() => { if (window.confirm(t('confirmDelete'))) deleteChat(chat.id); setMenu(false); }}>
              <Trash2 size={14} /> {t('delete')}
            </button>
          </div>
        </>
      )}
      {folder && <span className="absolute bottom-1.5 right-2 text-[10px] text-ink-400">{folder.name}</span>}
    </div>
  );
}

export function Sidebar() {
  const t = useT();
  const chats = useStore((s) => s.chats);
  const folders = useStore((s) => s.folders);
  const search = useStore((s) => s.search);
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const setSidebarOpen = useStore((s) => s.setSidebarOpen);
  const setSearch = useStore((s) => s.setSearch);
  const createChat = useStore((s) => s.createChat);
  const addFolder = useStore((s) => s.addFolder);
  const setView = useStore((s) => s.setView);
  const view = useStore((s) => s.view);
  const [folderFilter, setFolderFilter] = useState('');

  if (!sidebarOpen) {
    return (
      <div className="flex shrink-0 flex-col items-center gap-2 border-r border-ink-200 bg-ink-50 py-3 dark:border-ink-800 dark:bg-ink-950 px-2">
        <button className="icon-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar">
          <PanelLeftOpen size={18} />
        </button>
        <button className="icon-btn" onClick={() => createChat()} aria-label={t('newChat')}>
          <Plus size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('prompts')} aria-label={t('prompts')}>
          <BookOpen size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('characters')} aria-label={t('characters')}>
          <Bot size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('agents')} aria-label="AI agents">
          <Sparkles size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('tools')} aria-label="Tools and plugins">
          <Wrench size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('knowledge')} aria-label="Knowledge">
          <BookMarked size={18} />
        </button>
        <button className="icon-btn" onClick={() => setView('memory')} aria-label="Memory">
          <Brain size={18} />
        </button>
        <button className="icon-btn mt-auto" onClick={() => setView('settings')} aria-label={t('settings')}>
          <Settings size={18} />
        </button>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filtered = chats.filter((c) => {
    if (folderFilter && c.folderId !== folderFilter) return false;
    if (!q) return true;
    return c.title.toLowerCase().includes(q) || c.messages.some((m) => m.content.toLowerCase().includes(q));
  });

  return (
    <aside className="flex w-[272px] shrink-0 flex-col border-r border-ink-200 bg-ink-50 dark:border-ink-800 dark:bg-ink-950">
      <div className="flex items-center justify-between px-3 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500 text-sm font-bold text-white">O</div>
          <span className="text-sm font-semibold tracking-tight">OpenMind Chat</span>
        </div>
        <button className="icon-btn" onClick={() => setSidebarOpen(false)} aria-label="Collapse sidebar">
          <ChevronsLeft size={18} />
        </button>
      </div>

      <div className="space-y-2 px-3">
        <button className="btn btn-primary w-full justify-start" onClick={() => createChat()}>
          <Plus size={16} /> {t('newChat')}
        </button>
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-ink-400" />
          <input className="input pl-8" placeholder={t('searchChats')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <select className="input py-1.5 text-xs" value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
            <option value="">{t('allChats')}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <button
            className="icon-btn shrink-0"
            title={t('newFolder')}
            onClick={() => {
              const name = window.prompt(t('newFolder'));
              if (name?.trim()) addFolder(name.trim());
            }}
          >
            <FolderPlus size={16} />
          </button>
        </div>
      </div>

      <div className="scroll-thin mt-3 flex-1 overflow-y-auto px-2 pb-3">
        {filtered.length === 0 && (
          <div className="px-3 py-10 text-center text-xs text-ink-400">
            {q ? t('noResults') : t('noChatsHint')}
          </div>
        )}
        {groupChats(filtered).map(([label, items]) => (
          <div key={label} className="mb-3">
            <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-400">{label}</div>
            <div className="space-y-0.5">
              {items.map((chat) => (
                <ChatRow key={chat.id} chat={chat} />
              ))}
            </div>
          </div>
        ))}
        {folders.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1 px-2">
            {folders.map((f) => (
              <span key={f.id} className="chip">
                <FolderIcon size={11} /> {f.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-0.5 border-t border-ink-200 p-1.5 dark:border-ink-800">
        {([
          ['prompts', BookOpen, t('prompts')],
          ['characters', Bot, t('characters')],
          ['agents', Sparkles, 'Agents'],
          ['tools', Wrench, 'Tools'],
          ['knowledge', BookMarked, 'Knowledge'],
          ['memory', Brain, 'Memory'],
          ['settings', Settings, t('settings')],
        ] as const).map(([name, Icon, label]) => (
          <button
            key={name}
            className={clsx('btn btn-ghost flex-col gap-1 px-0.5 py-2 text-[10px]', view === name && 'bg-ink-100 dark:bg-ink-800')}
            onClick={() => setView(name)}
          >
            <Icon size={15} /> <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
