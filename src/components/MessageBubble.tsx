import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, RefreshCw, User, Wrench } from 'lucide-react';
import type { Message } from '../types';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { clsx, formatDate } from '../lib/utils';

interface Props {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
}

export function MessageBubble({ message, streaming, onRegenerate }: Props) {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const [copied, setCopied] = useState(false);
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

        {message.content ? (
          isUser ? (
            <div className="whitespace-pre-wrap prose-chat">{message.content}</div>
          ) : (
            <div className="prose-chat">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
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

      {!streaming && (
        <div className="mt-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button className="btn btn-ghost px-2 py-1 text-[11px]" onClick={copy}>
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? t('copied') : t('copy')}
          </button>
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
