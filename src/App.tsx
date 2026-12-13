import { useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { PromptLibrary } from './components/PromptLibrary';
import { Characters } from './components/Characters';
import { Agents } from './components/Agents';
import { Tools } from './components/Tools';
import { Knowledge } from './components/Knowledge';
import { Memory } from './components/Memory';
import { Settings } from './components/Settings';
import { useStore } from './store/useStore';

export function App() {
  const theme = useStore((s) => s.settings.theme);
  const view = useStore((s) => s.view);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        useStore.getState().createChat();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-full w-full overflow-hidden">
      <Sidebar />
      {view === 'chat' && <ChatView />}
      {view === 'prompts' && <PromptLibrary />}
      {view === 'characters' && <Characters />}
      {view === 'agents' && <Agents />}
      {view === 'tools' && <Tools />}
      {view === 'knowledge' && <Knowledge />}
      {view === 'memory' && <Memory />}
      {view === 'settings' && <Settings />}
    </div>
  );
}
