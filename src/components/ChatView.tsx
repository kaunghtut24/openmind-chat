import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  GitFork,
  MessageSquarePlus,
  Pin,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useStore, makeMessage } from '../store/useStore';
import { useT } from '../lib/i18n';
import { streamChat, type WireMessage } from '../lib/providers';
import { buildToolDefinitions, executeTool, safeToolName } from '../lib/tools';
import { attachmentsToPrompt } from '../lib/files';
import { downloadText } from '../lib/utils';
import { MessageBubble } from './MessageBubble';
import { Composer } from './Composer';
import { Modal } from './Modal';
import type { Attachment, ModelConfig } from '../types';

const MAX_TOOL_ROUNDS = 6;

function beep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    /* audio is optional */
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function ChatView() {
  const t = useT();
  const chats = useStore((s) => s.chats);
  const activeChatId = useStore((s) => s.activeChatId);
  const models = useStore((s) => s.models);
  const activeModelId = useStore((s) => s.activeModelId);
  const characters = useStore((s) => s.characters);
  const plugins = useStore((s) => s.plugins);
  const agents = useStore((s) => s.agents);
  const knowledge = useStore((s) => s.knowledge);
  const toolSettings = useStore((s) => s.toolSettings);
  const settings = useStore((s) => s.settings);
  const createChat = useStore((s) => s.createChat);
  const selectChat = useStore((s) => s.selectChat);
  const addMessage = useStore((s) => s.addMessage);
  const patchChat = useStore((s) => s.patchChat);
  const togglePin = useStore((s) => s.togglePin);
  const deleteChat = useStore((s) => s.deleteChat);
  const forkChat = useStore((s) => s.forkChat);
  const clearMessages = useStore((s) => s.clearMessages);

  const chat = chats.find((c) => c.id === activeChatId);
  const model = models.find((m) => m.id === (chat?.modelId ?? activeModelId)) ?? models.find((m) => m.enabled);
  const agent = agents.find((a) => a.id === chat?.agentId);
  const [streamText, setStreamText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [abort, setAbort] = useState<AbortController | null>(null);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<((chatId: string, model: ModelConfig | undefined) => void) | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat?.messages.length, streamText]);

  useEffect(() => () => abort?.abort(), [abort]);

  const needsKey = !!model && ['openai', 'anthropic', 'gemini'].includes(model.provider) && !model.apiKey;

  const toolsFor = (target: ChatLike) => {
    const selectedAgent = agents.find((a) => a.id === target.agentId);
    const defs = buildToolDefinitions(plugins, toolSettings, selectedAgent?.pluginIds ?? []);
    if (!selectedAgent) return defs;
    return defs.filter((d) =>
      selectedAgent.tools.includes(d.function.name as any) ||
      selectedAgent.pluginIds.some((id) => {
        const p = plugins.find((x) => x.id === id);
        return p ? safeToolName(p.name) === d.function.name : false;
      }),
    );
  };

  const runCompletion = async (chatId: string, usedModel: ModelConfig | undefined, round = 0): Promise<void> => {
    const state = useStore.getState();
    const target = state.chats.find((c) => c.id === chatId);
    if (!target || !usedModel) return;
    if (['openai', 'anthropic', 'gemini'].includes(usedModel.provider) && !usedModel.apiKey) {
      state.addMessage(chatId, makeMessage('assistant', t('noApiKey'), { error: true, model: usedModel.name }));
      return;
    }

    const wire: WireMessage[] = target.messages
      .filter((m) => m.role !== 'system' && !m.error)
      .map((m) => ({
        role: m.role,
        text: m.content,
        images: (m.attachments ?? []).filter((a) => a.dataUrl && a.type.startsWith('image/')).map((a) => a.dataUrl!),
        toolCalls: m.toolCalls,
        toolResult: m.toolResult,
      }));

    const systemParts = [target.systemPrompt];
    if (state.memory.length) {
      systemParts.push(`Facts to remember about the user:\n${state.memory.map((fact, i) => `${i + 1}. ${fact}`).join('\n')}`);
    }
    for (const id of target.knowledgeIds ?? []) {
      const item = state.knowledge.find((k) => k.id === id);
      if (item) systemParts.push(`Knowledge — ${item.name}:\n${item.content}`);
    }
    const system = systemParts.filter(Boolean).join('\n\n');

    const controller = new AbortController();
    setAbort(controller);
    if (round === 0) setStreaming(true);
    setStreamText('');
    let output = '';

    try {
      const result = await streamChat({
        model: usedModel,
        system,
        messages: wire,
        tools: toolsFor(target),
        signal: controller.signal,
        onToken: (token) => {
          output += token;
          setStreamText(output);
        },
      });

      if (result.toolCalls.length && round < MAX_TOOL_ROUNDS) {
        addMessage(
          chatId,
          makeMessage('assistant', output, { model: usedModel.name, toolCalls: result.toolCalls }),
        );
        setStreamText('');
        for (const call of result.toolCalls) {
          const args = parseArgs(call.arguments);
          const content = await executeTool(call.name, args, plugins, toolSettings);
          addMessage(
            chatId,
            makeMessage('tool', '', { toolResult: { id: call.id, name: call.name, content } }),
          );
        }
        await runCompletion(chatId, usedModel, round + 1);
        return;
      }

      if (output.trim()) addMessage(chatId, makeMessage('assistant', output, { model: usedModel.name }));
      if (settings.soundOnComplete) beep();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const partial = output.trim();
      addMessage(
        chatId,
        makeMessage('assistant', partial ? `${partial}\n\n---\n⚠️ ${message}` : `⚠️ ${message}`, {
          error: true,
          model: usedModel.name,
        }),
      );
    } finally {
      setStreaming(false);
      setStreamText('');
      setAbort(null);
    }
  };

  runRef.current = (chatId, usedModel) => void runCompletion(chatId, usedModel);

  useEffect(() => {
    const handler = (event: Event) => {
      const { chatId } = (event as CustomEvent<{ chatId: string }>).detail;
      const state = useStore.getState();
      state.selectChat(chatId);
      const target = state.chats.find((c) => c.id === chatId);
      const used = state.models.find((m) => m.id === (target?.modelId ?? state.activeModelId));
      runRef.current?.(chatId, used);
    };
    window.addEventListener('openmind:send', handler);
    return () => window.removeEventListener('openmind:send', handler);
  }, []);

  const send = (text: string, attachments: Attachment[]) => {
    let chatId = activeChatId;
    if (!chatId) chatId = createChat(undefined, undefined, agent);
    const extra = attachmentsToPrompt(attachments);
    addMessage(chatId, makeMessage('user', `${text}${extra}`, { attachments }));
    const usedModel = models.find((m) => m.id === (activeChatId ? (chat?.modelId ?? activeModelId) : activeModelId));
    void runCompletion(chatId, usedModel);
  };

  const regenerate = () => {
    if (!chat || !model) return;
    const lastUserIdx = chat.messages.map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx < 0) return;
    patchChat(chat.id, { messages: chat.messages.slice(0, lastUserIdx + 1) });
    void runCompletion(chat.id, model);
  };

  const editMessage = (id: string, content: string) => {
    if (!chat || !model) return;
    const idx = chat.messages.findIndex((m) => m.id === id);
    if (idx < 0 || !content.trim()) return;
    patchChat(chat.id, {
      messages: chat.messages.slice(0, idx + 1).map((m, i) => (i === idx ? { ...m, content: content.trim(), attachments: undefined } : m)),
    });
    void runCompletion(chat.id, model);
  };

  const exportChat = () => {
    if (!chat) return;
    const md = [`# ${chat.title}`, '', `> Model: ${model?.name ?? 'unknown'}`, '']
      .concat(chat.messages.map((m) => `## ${m.role === 'user' ? t('you') : m.role === 'tool' ? `Tool: ${m.toolResult?.name ?? 'tool'}` : t('assistant')}\n\n${m.content}${m.toolResult ? `\n\n\`\`\`\n${m.toolResult.content}\n\`\`\`` : ''}`))
      .join('\n\n');
    downloadText(`${chat.title.replace(/[^\w-]+/g, '_')}.md`, md, 'text/markdown');
  };

  const toolCount = toolsFor(chat ?? ({ agentId: undefined } as any)).length;

  if (!chat) {
    return (
      <main className="flex flex-1 flex-col bg-white dark:bg-ink-950">
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-500 text-2xl font-bold text-white shadow-lg shadow-accent-500/25">O</div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('welcome')}</h1>
          <p className="mt-2 max-w-md text-sm text-ink-500 dark:text-ink-400">{t('emptyHint')}</p>
          <button className="btn btn-primary mt-6" onClick={() => createChat()}>
            <MessageSquarePlus size={16} /> {t('newChat')}
          </button>
          <div className="mt-10 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
            {['Explain a concept simply', 'Write a short story', 'Debug my code', 'Brainstorm ideas'].map((s) => (
              <button
                key={s}
                className="card text-left text-sm text-ink-600 hover:border-accent-500 dark:text-ink-300"
                onClick={() => {
                  const id = createChat();
                  addMessage(id, makeMessage('user', s));
                  setTimeout(() => window.dispatchEvent(new CustomEvent('openmind:send', { detail: { chatId: id } })), 50);
                }}
              >
                <Sparkles size={14} className="mb-2 text-accent-500" />
                {s}
              </button>
            ))}
          </div>
        </div>
        <Composer onSend={send} streaming={streaming} onStop={() => abort?.abort()} disabled={needsKey} />
      </main>
    );
  }

  const character = characters.find((c) => c.id === chat.characterId);

  return (
    <main className="flex flex-1 flex-col bg-white dark:bg-ink-950">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-ink-200 px-4 dark:border-ink-800">
        <div className="min-w-0 flex-1">
          <div
            className="truncate text-sm font-semibold"
            onDoubleClick={() => {
              const title = window.prompt(t('rename'), chat.title);
              if (title?.trim()) patchChat(chat.id, { title: title.trim() });
            }}
            title="Double-click to rename"
          >
            {chat.title}
          </div>
          <div className="flex items-center gap-2 truncate text-[11px] text-ink-400">
            {agent ? <span>{agent.emoji} {agent.name}</span> : character ? <span>{character.emoji} {character.name}</span> : <span>{model?.name ?? ''}</span>}
            {toolCount > 0 && <span className="chip py-0"><Wrench size={10} /> {toolCount}</span>}
            <span>· {chat.messages.length} messages</span>
          </div>
        </div>
        <button className="icon-btn" onClick={() => togglePin(chat.id)} title={chat.pinned ? t('unpin') : t('pin')}>
          <Pin size={16} className={chat.pinned ? 'text-accent-500' : ''} fill={chat.pinned ? 'currentColor' : 'none'} />
        </button>
        <button className="icon-btn" onClick={() => setKnowledgeOpen(true)} title="Attach knowledge">
          <BookOpen size={16} />
        </button>
        <button className="icon-btn" onClick={() => forkChat(chat.id)} title={t('fork')}>
          <GitFork size={16} />
        </button>
        <button className="icon-btn" onClick={exportChat} title={t('exportData')}>
          <Download size={16} />
        </button>
        <button className="icon-btn" onClick={() => { if (window.confirm('Clear all messages in this chat?')) clearMessages(chat.id); }} title={t('clearChat')}>
          <X size={16} />
        </button>
        <button className="icon-btn text-red-500 hover:text-red-600" onClick={() => { if (window.confirm(t('confirmDelete'))) { deleteChat(chat.id); selectChat(null); } }} title={t('delete')}>
          <Trash2 size={16} />
        </button>
      </header>

      <div className="scroll-thin flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4">
          {chat.messages.length === 0 && !streaming && (
            <div className="flex flex-col items-center py-20 text-center text-ink-400">
              <Sparkles size={28} className="mb-3 text-accent-500" />
              <p className="text-sm">{agent ? `${agent.emoji} ${agent.name}` : t('emptyTitle')}</p>
              <p className="mt-1 text-xs">{agent?.description || t('emptyHint')}</p>
              {agent && agent.starterPrompts.length > 0 && (
                <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {agent.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      className="card text-left text-sm text-ink-600 hover:border-accent-500 dark:text-ink-300"
                      onClick={() => {
                        addMessage(chat.id, makeMessage('user', prompt));
                        void runCompletion(chat.id, model);
                      }}
                    >
                      <Sparkles size={13} className="mb-1.5 text-accent-500" />
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {chat.messages.map((m, i) => (
            <MessageBubble
              key={m.id}
              message={m}
              onRegenerate={m.role === 'assistant' && i === chat.messages.length - 1 ? regenerate : undefined}
              onEdit={m.role === 'user' ? (content) => editMessage(m.id, content) : undefined}
            />
          ))}
          {streaming && <MessageBubble message={makeMessage('assistant', streamText, { model: model?.name })} streaming />}
          <div ref={bottomRef} className="h-4" />
        </div>
      </div>

      <Composer onSend={send} streaming={streaming} onStop={() => abort?.abort()} disabled={needsKey} />

      <Modal open={knowledgeOpen} onClose={() => setKnowledgeOpen(false)} title="Attach knowledge">
        {knowledge.length === 0 ? (
          <p className="text-sm text-ink-400">No knowledge entries yet. Create one in the Knowledge page.</p>
        ) : (
          <div className="space-y-2">
            {knowledge.map((item) => {
              const checked = !!chat.knowledgeIds?.includes(item.id);
              return (
                <label key={item.id} className="card flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 accent-accent-500"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? (chat.knowledgeIds ?? []).filter((x) => x !== item.id)
                        : [...(chat.knowledgeIds ?? []), item.id];
                      patchChat(chat.id, { knowledgeIds: next });
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block text-xs text-ink-400">{item.description || `${item.content.length} characters`}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </Modal>
    </main>
  );
}

type ChatLike = { agentId?: string };
