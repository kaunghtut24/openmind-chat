import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy, Pencil, RefreshCw, User, Volume2, VolumeX, Wrench } from 'lucide-react';
import type { Message } from '../types';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { clsx, formatDate } from '../lib/utils';
import { Modal } from './Modal';
import 'katex/dist/katex.min.css';

interface Props {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
  onEdit?: (content: string) => void;
}

function nodeText(node: ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    return nodeText((node as { props: { children?: ReactNode } }).props.children);
  }
  return '';
}

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div>
      <div className="flex justify-end gap-2 pb-1">
        {['html', 'xml', 'svg'].includes(lang) && (
          <button className="rounded bg-ink-700 px-2 py-0.5 text-[10px] text-ink-200 hover:bg-ink-600" onClick={() => setPreview(true)}>
            Preview
          </button>
        )}
        <button className="rounded bg-ink-700 px-2 py-0.5 text-[10px] text-ink-200 hover:bg-ink-600" onClick={() => void copy()}>
          {copied ? <Check size={11} className="inline" /> : <Copy size={11} className="inline" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="!mt-0"><code className={lang ? `language-${lang}` : ''}>{code}</code></pre>
      <Modal open={preview} onClose={() => setPreview(false)} title="HTML preview" width="max-w-4xl">
        <iframe title="Artifact preview" sandbox="allow-scripts allow-forms allow-modals" srcDoc={code} className="h-[60vh] w-full rounded-lg border border-ink-200 bg-white dark:border-ink-700" />
      </Modal>
    </div>
  );
}

const markdownComponents = {
  pre: ({ children }: { children?: ReactNode }) => {
    const element = Array.isArray(children) ? children[0] : children;
    let lang = '';
    if (element && typeof element === 'object' && 'props' in element) {
      const className = (element as { props?: { className?: string } }).props?.className ?? '';
      lang = className.match(/language-([\w-]+)/)?.[1] ?? '';
    }
    return <CodeBlock code={nodeText(children)} lang={lang} />;
  },
} as any;

export function MessageBubble({ message, streaming, onRegenerate, onEdit }: Props) {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [speaking, setSpeaking] = useState(false);
  const isUser = message.role === 'user';
  const isTool = message.role === 'tool';

  if (isTool) {
    const result = message.toolResult;
    return (
      <div className="my-2 flex animate-fade-up items-start gap-2 rounded-xl border border-accent-500/25 bg-accent-500/5 px-3 py-2 text-xs">
        <Wrench size={14} className="mt-0.5 shrink-0 text-accent-500" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-accent-600 dark:text-accent-400">{result?.name ?? 'Tool'}</div>
          <pre className="scroll-thin mt-1 max-h-40 overflow-auto whitespace-pre-wrap text-[11px] text-ink-600 dark:text-ink-300">
            {result?.content || '(no output)'}
          </pre>
        </div>
      </div>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const speak = () => {
    if (typeof window.speechSynthesis === 'undefined') {
      window.alert('Text-to-speech is not supported in this browser.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(message.content.replace(/```[\s\S]*?```/g, ' [code block] '));
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  };

  return (
    <div className={clsx('group animate-fade-up py-4', isUser ? 'ml-auto max-w-[85%]' : 'mr-auto max-w-full')}>
      <div className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
        {isUser ? <User size={13} /> : <span className="flex h-4 w-4 items-center justify-center rounded bg-accent-500 text-[9px] text-white">O</span>}
        {isUser ? t('you') : (message.model ?? t('assistant'))}
        {settings.showTimestamps && <span className="font-normal normal-case">{formatDate(message.createdAt)}</span>}
      </div>

      <div
        className={clsx(
          'rounded-2xl px-4 py-3 text-[15px] leading-relaxed',
          isUser
            ? 'bg-accent-500/10 text-ink-800 dark:bg-accent-500/15 dark:text-ink-50'
            : message.error
              ? 'border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
              : 'bg-ink-50 text-ink-800 dark:bg-ink-900 dark:text-ink-100',
        )}
        style={{ fontSize: settings.fontSize }}
      >
        {message.attachments && message.attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {message.attachments.filter((a) => a.dataUrl && a.type.startsWith('image/')).map((a) => (
              <a key={a.id} href={a.dataUrl} target="_blank" rel="noreferrer">
                <img src={a.dataUrl} alt={a.name} className="h-24 w-24 rounded-lg border border-ink-200 object-cover dark:border-ink-700" />
              </a>
            ))}
            {message.attachments.filter((a) => !a.dataUrl || !a.type.startsWith('image/')).map((a) => (
              <span key={a.id} className="chip">📎 {a.name}</span>
            ))}
          </div>
        )}

        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1">
            {message.toolCalls.map((call) => (
              <span key={call.id} className="chip text-accent-600 dark:text-accent-400">
                <Wrench size={11} /> {call.name}
              </span>
            ))}
          </div>
        )}

        {editing ? (
          <div>
            <textarea className="input min-h-[100px]" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <div className="mt-2 flex gap-2">
              <button className="btn btn-primary px-2 py-1 text-xs" onClick={() => { onEdit?.(draft); setEditing(false); }}>{t('save')}</button>
              <button className="btn px-2 py-1 text-xs" onClick={() => { setDraft(message.content); setEditing(false); }}>{t('cancel')}</button>
            </div>
          </div>
        ) : message.content ? (
          isUser ? (
            <div className="whitespace-pre-wrap prose-chat">{message.content}</div>
          ) : (
            <div className="prose-chat">
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[rehypeKatex]}
                components={markdownComponents}
              >
                {message.content}
              </ReactMarkdown>
              {streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-accent-500 align-middle" />}
            </div>
          )
        ) : streaming ? (
          <div className="flex items-center gap-1 py-1">
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-accent-500" />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-accent-500" style={{ animationDelay: '0.2s' }} />
            <span className="typing-dot h-1.5 w-1.5 rounded-full bg-accent-500" style={{ animationDelay: '0.4s' }} />
          </div>
        ) : null}
      </div>

      {!streaming && !editing && (
        <div className="mt-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={() => void copy()}>
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? t('copied') : t('copy')}
          </button>
          {onEdit && (
            <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={() => { setDraft(message.content); setEditing(true); }}>
              <Pencil size={12} /> {t('edit')}
            </button>
          )}
          {!isUser && message.content && (
            <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={speak}>
              {speaking ? <VolumeX size={12} /> : <Volume2 size={12} />} {speaking ? 'Stop' : 'Read aloud'}
            </button>
          )}
          {onRegenerate && (
            <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={onRegenerate}>
              <RefreshCw size={12} /> {t('regenerate')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
