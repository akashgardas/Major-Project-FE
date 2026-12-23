import { useRef, useState } from 'react';
import type { FormEvent, ReactNode, Ref } from 'react';
import { BookOpen, Check, ChevronDown, Copy, FileText, Library, Send, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Source, StudyDocument, TutorMessage } from '../../types/tutor';
import { StudentAvatar } from '../ui/StudentAvatar';
import { LoadingState } from '../ui/LoadingState';
import { canSendQuestion, maximumQuestionLength, shouldSendOnEnter } from './workspace';
import type { TutorMode } from './workspace';

export function TutorMark() {
  return <span className="tutor-assistant-mark" aria-hidden="true"><BookOpen size={20} strokeWidth={1.8} /><span /></span>;
}

export function TutorModeSelector({ mode, locked, activeConversation, onMode }: {
  mode: TutorMode; locked: boolean; activeConversation: string | null; onMode: (mode: TutorMode) => void;
}) {
  return <div>
    <fieldset className="tutor-mode-selector" disabled={locked}>
      <legend className="sr-only">Tutor mode</legend>
      {([{ value: 'general', label: 'General AI Tutor', Icon: Sparkles }, { value: 'documents', label: 'Study materials chat', Icon: Library }] as const).map(({ value, label, Icon }) => <label key={value} data-selected={mode === value}>
        <input type="radio" name="tutor-mode" className="sr-only" checked={mode === value} onChange={() => onMode(value)} />
        <Icon size={18} aria-hidden="true" /><span>{label}</span>{mode === value && <Check size={15} aria-hidden="true" />}
      </label>)}
    </fieldset>
    <p className="tutor-mode-description">{mode === 'general' ? 'AI-generated explanations without study documents.' : 'Answers grounded in your selected study materials, with references when available.'}{activeConversation && <span className="tutor-mode-lock"> Start a new conversation to change mode.</span>}</p>
  </div>;
}

function CopyButton({ label, getText }: { label: string; getText: () => string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(getText());
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }
  return <button type="button" className="tutor-copy-button" aria-label={label} onClick={() => void copy()}>
    {status === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    <span aria-live="polite">{status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : label}</span>
  </button>;
}

function CodeBlock({ children }: { children: ReactNode }) {
  const code = useRef<HTMLPreElement>(null);
  return <div className="tutor-code-block"><div className="tutor-code-toolbar"><span>Code</span><CopyButton label="Copy code" getText={() => code.current?.textContent ?? ''} /></div><pre ref={code}>{children}</pre></div>;
}

function Sources({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return <details className="tutor-sources">
    <summary><FileText size={17} aria-hidden="true" /><span>Retrieved Sources <span className="text-text-secondary">({sources.length})</span></span><ChevronDown size={17} className="tutor-source-chevron" aria-hidden="true" /></summary>
    <ol className="tutor-source-list">{sources.map((source, index) => <li key={`${source.reference}:${index}`}>
      <span className="tutor-source-reference">[{source.reference}]</span>
      <div className="min-w-0"><p className="font-semibold wrap-break-word">{source.source}</p>
        <p className="text-xs text-text-secondary wrap-break-word">{[
          source.page != null ? `Page ${source.page}` : null,
          source.slide != null ? `Slide ${source.slide}` : null,
          source.sheet ? `Sheet ${source.sheet}` : null,
          source.chunk_index != null ? `Chunk ${source.chunk_index}` : null,
        ].filter(Boolean).join(' · ')}</p>
      </div>
    </li>)}</ol>
  </details>;
}

export function TutorMessageView({ message, studentName }: { message: TutorMessage; studentName: string }) {
  const assistant = message.role === 'assistant';
  return <article className={`tutor-message tutor-message-${message.role}`} aria-label={assistant ? 'LearnSphere Tutor response' : 'Your message'}>
    <div className="tutor-message-author">{assistant ? <TutorMark /> : <StudentAvatar name={studentName} className="size-8 text-xs" />}<span className="font-semibold">{assistant ? 'LearnSphere Tutor' : 'You'}</span></div>
    <div className="tutor-message-content">
      {assistant ? <div className="tutor-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ pre: ({ children }) => <CodeBlock>{children}</CodeBlock> }}>{message.content}</ReactMarkdown></div> : <p className="whitespace-pre-wrap wrap-break-word">{message.content}</p>}
      <Sources sources={message.sources} />
      {assistant && <div className="tutor-message-actions"><CopyButton label="Copy response" getText={() => message.content} /></div>}
    </div>
  </article>;
}

export function TutorPendingMessage({ question, studentName }: { question: string; studentName: string }) {
  return <article className="tutor-message tutor-message-user" aria-label="Your outgoing question"><div className="tutor-message-author"><StudentAvatar name={studentName} className="size-8 text-xs" /><span className="font-semibold">You</span></div><div className="tutor-message-content"><p className="whitespace-pre-wrap wrap-break-word">{question}</p></div></article>;
}

export function TutorThinking({ message }: { message: string }) {
  return <div className="tutor-thinking"><TutorMark /><div><p className="font-semibold text-sm">LearnSphere Tutor</p><LoadingState>{message}</LoadingState></div></div>;
}

export function TutorComposer({ question, mode, documents, selectedDocs, busy, composerRef, onChange, onSend, onMaterials }: {
  question: string; mode: TutorMode; documents: StudyDocument[]; selectedDocs: string[]; busy: boolean;
  composerRef: Ref<HTMLTextAreaElement>; onChange: (value: string) => void; onSend: () => void; onMaterials: () => void;
}) {
  const canSend = canSendQuestion(question, mode, selectedDocs, busy);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSend) onSend();
  }
  const selection = selectedDocs.map(id => documents.find(document => document.id === id)?.filename).filter(Boolean);
  return <div className="tutor-composer-area">
    <form className="tutor-composer" onSubmit={submit}>
      {mode === 'documents' && <div className="tutor-composer-materials"><span className="flex min-w-0 items-center gap-2"><Library size={18} className="shrink-0 text-copper" aria-hidden="true" /><span className="min-w-0"><span className="font-semibold">{selectedDocs.length ? `${selectedDocs.length} selected ${selectedDocs.length === 1 ? 'document' : 'documents'}` : 'Select study materials'}</span>{selection.length > 0 && <span className="tutor-composer-filenames" title={selection.join(', ')}>{selection.join(', ')}</span>}</span></span><button type="button" className="tutor-text-button shrink-0" onClick={onMaterials}>Manage</button></div>}
      <div className="tutor-composer-field">
        <textarea ref={composerRef} value={question} disabled={busy} rows={2} maxLength={maximumQuestionLength} onChange={event => onChange(event.target.value)} aria-label="Ask the AI Tutor" placeholder={mode === 'general' ? 'Ask a learning question…' : 'Ask about your study materials…'} onKeyDown={event => {
          if (shouldSendOnEnter({ key: event.key, shiftKey: event.shiftKey, isComposing: event.nativeEvent.isComposing, keyCode: event.nativeEvent.keyCode })) {
            event.preventDefault();
            if (canSend) event.currentTarget.form?.requestSubmit();
          }
        }} />
        <button type="submit" aria-label="Send question" disabled={!canSend} className="tutor-send-button"><Send size={20} aria-hidden="true" /><span>Send</span></button>
      </div>
      <div className="tutor-composer-footer"><span>Enter to send · Shift+Enter for a new line</span><span className="tabular-nums">{question.length}/{maximumQuestionLength}</span></div>
    </form>
  </div>;
}
