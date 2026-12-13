import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Paperclip, Square, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useT } from '../lib/i18n';
import { attachmentFromFile } from '../lib/files';
import { clsx } from '../lib/utils';
import type { Attachment } from '../types';

interface Props {
  onSend: (text: string, attachments: Attachment[]) => void;
  streaming: boolean;
  onStop: () => void;
  disabled?: boolean;
}

export function Composer({ onSend, streaming, onStop, disabled }: Props) {
  const t = useT();
  const settings = useStore((s) => s.settings);
  const models = useStore((s) => s.models);
  const activeModelId = useStore((s) => s.activeModelId);
  const setActiveModel = useStore((s) => s.setActiveModel);
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [listening, setListening] = useState(false);
  const [busyFiles, setBusyFiles] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void } | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  useEffect(() => {
    const Handler = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Handler) return;
    const rec = new Handler();
    rec.lang = settings.language === 'vi' ? 'vi-VN' : settings.language === 'zh' ? 'zh-CN' : 'en-US';
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript;
      setText(transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    return () => {
      rec.stop();
      recognitionRef.current = null;
    };
  }, [settings.language]);

  const submit = () => {
    const value = text.trim();
    if ((!value && attachments.length === 0) || streaming || disabled) return;
    onSend(value || '(see attachment)', attachments);
    setText('');
    setAttachments([]);
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusyFiles(true);
    try {
      const loaded = await Promise.all(Array.from(files).map(attachmentFromFile));
      setAttachments((prev) => [...prev, ...loaded]);
    } finally {
      setBusyFiles(false);
    }
  };

  const toggleVoice = () => {
    const rec = recognitionRef.current;
    if (!rec) {
      window.alert('Speech recognition is not supported in this browser (try Chrome).');
      return;
    }
    if (listening) rec.stop();
    else {
      setListening(true);
      rec.start();
    }
  };

  return (
    <div className="border-t border-ink-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-ink-800 dark:bg-ink-950/80">
      <div className="mx-auto max-w-3xl">
        <div className="rounded-2xl border border-ink-200 bg-white shadow-sm focus-within:border-accent-500 focus-within:ring-2 focus-within:ring-accent-500/15 dark:border-ink-700 dark:bg-ink-900">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3 pt-3">
              {attachments.map((a) => (
                <span key={a.id} className="chip max-w-[200px]">
                  <span className="truncate">{a.type.startsWith('image/') ? '🖼' : '📄'} {a.name}</span>
                  <button onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))} className="ml-1 opacity-60 hover:opacity-100">
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            value={text}
            rows={1}
            disabled={disabled}
            placeholder={disabled ? t('noApiKey') : t('askAnything')}
            className="scroll-thin max-h-[220px] w-full resize-none bg-transparent px-4 py-3 text-sm outline-none placeholder:text-ink-400 disabled:cursor-not-allowed"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && settings.enterToSend && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="flex items-center gap-1 px-2 pb-2">
            <label className="icon-btn cursor-pointer" title={busyFiles ? 'Reading…' : t('attach')}>
              <Paperclip size={17} />
              <input type="file" multiple className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
            </label>
            <button className={clsx('icon-btn', listening && 'text-red-500')} onClick={toggleVoice} title={listening ? t('listening') : t('voiceInput')}>
              <Mic size={17} />
            </button>
            <div className="mx-1 h-5 w-px bg-ink-200 dark:bg-ink-700" />
            <select
              className="max-w-[180px] rounded-lg bg-transparent px-2 py-1.5 text-xs font-medium text-ink-500 outline-none hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800"
              value={activeModelId}
              onChange={(e) => setActiveModel(e.target.value)}
            >
              {models.filter((m) => m.enabled).map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <div className="ml-auto flex items-center gap-1">
              {streaming ? (
                <button className="icon-btn" onClick={onStop} title={t('stop')}>
                  <Square size={14} fill="currentColor" />
                </button>
              ) : (
                <button className="icon-btn bg-accent-500 text-white hover:bg-accent-600 hover:text-white disabled:opacity-40" onClick={submit} disabled={disabled || (!text.trim() && attachments.length === 0)} title={t('send')}>
                  <ArrowUp size={18} />
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-ink-400">
          OpenMind Chat · private, local-first, no license key
        </p>
      </div>
    </div>
  );
}
