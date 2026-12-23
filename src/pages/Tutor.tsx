import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PanelLeftOpen, Plus } from 'lucide-react';
import { useStudent } from '../contexts/authContext';
import { roadmapTopicLink, topicReference } from '../components/learning/topicLinks';
import type { TopicReference } from '../components/learning/topicLinks';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { api, coursesApi } from '../services/api';
import { uploadDocuments, getDocuments, deleteDocument, createConversation, getConversations, getConversationMessages, deleteConversation, sendMessage } from '../services/tutorApi';
import type { StudyDocument, Conversation, TutorMessage } from '../types/tutor';
import { TutorSidebar } from '../components/tutor/TutorSidebar';
import type { TutorTab } from '../components/tutor/TutorSidebar';
import { TutorWelcome } from '../components/tutor/TutorWelcome';
import { TutorComposer, TutorMark, TutorMessageView, TutorModeSelector, TutorPendingMessage, TutorThinking } from '../components/tutor/TutorChat';
import { canChangeMode, canSendQuestion, conversationMode, followUpSuggestions, learningSuggestions, maximumQuestionLength, toggleDocumentSelection } from '../components/tutor/workspace';
import type { TutorMode } from '../components/tutor/workspace';
import '../components/tutor/tutor.css';

type TutorAction = 'initializing' | 'opening' | 'uploading' | 'deleting-document' | 'deleting-conversation' | 'sending' | 'refreshing';
const loadCourses = (signal: AbortSignal) => coursesApi.list(20, 0, signal);
const compactQuery = '(max-width: 1199px)';

function actionMessage(action: TutorAction, mode: TutorMode) {
  switch (action) {
    case 'initializing': return 'Opening your study workspace';
    case 'opening': return 'Retrieving your conversation';
    case 'uploading': return 'Processing your study materials';
    case 'deleting-document': return 'Updating your study materials';
    case 'deleting-conversation': return 'Updating your conversations';
    case 'sending': return mode === 'documents' ? 'Reviewing your study material' : 'Preparing your response';
    case 'refreshing': return 'Retrieving the saved conversation';
  }
}

export default function Tutor() {
  const [params] = useSearchParams();
  const linkedConversation = params.get('conversation');
  const courseId = params.get('course');
  const topicId = params.get('topicId');
  const learningTopic = useMemo(() => topicReference(courseId, topicId), [courseId, topicId]);
  return <TutorWorkspace key={JSON.stringify([linkedConversation, learningTopic])} linkedConversation={linkedConversation} learningTopic={learningTopic} />;
}

function TutorWorkspace({ linkedConversation, learningTopic }: {
  linkedConversation: string | null; learningTopic: TopicReference | null;
}) {
  const student = useStudent();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [mode, setMode] = useState<TutorMode>('general');
  const [action, setAction] = useState<TutorAction | null>('initializing');
  const [error, setError] = useState('');
  const [initializationFailed, setInitializationFailed] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicChatId, setTopicChatId] = useState<string | null>(null);
  const [tab, setTab] = useState<TutorTab>('conversations');
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(compactQuery).matches);
  const [sidebarOpen, setSidebarOpen] = useState(!compact);
  const requestInFlight = useRef(true);
  const mounted = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const sidebarShell = useRef<HTMLDivElement>(null);
  const { resource: courseResource } = useDashboardResource(loadCourses);
  const busy = action !== null;
  const activeChat = conversations.find(chat => chat.id === activeConversation);
  const topics = learningSuggestions(topicTitle, student.interests, courseResource.status === 'ready'
    ? courseResource.data.filter(course => course.status === 'active').map(course => course.subject) : []);
  const welcome = !activeConversation && !messages.length && !pendingQuestion && action !== 'initializing' && action !== 'opening';

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const media = window.matchMedia(compactQuery);
    function change(event: MediaQueryListEvent) {
      setCompact(event.matches);
      setSidebarOpen(!event.matches);
    }
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (compact && sidebarOpen) sidebarShell.current?.querySelector<HTMLButtonElement>('button[aria-label="Collapse Tutor sidebar"]')?.focus();
  }, [compact, sidebarOpen]);

  useEffect(() => {
    if (messages.length || pendingQuestion) {
      const history = historyRef.current;
      if (history) history.scrollTop = history.scrollHeight;
    }
  }, [messages, pendingQuestion]);

  useEffect(() => {
    const controller = new AbortController();
    async function initialize() {
      try {
        const [docs, chats, topic] = await Promise.all([
          getDocuments(controller.signal),
          getConversations(controller.signal),
          learningTopic ? coursesApi.topic(learningTopic.courseId, learningTopic.topicId, controller.signal) : null,
        ]);
        if (controller.signal.aborted) return;
        setDocuments(docs);
        setConversations(chats);
        if (topic?.kind === 'topic') setTopicTitle(topic.title);
        if (linkedConversation) {
          const chat = chats.find(item => item.id === linkedConversation);
          if (!chat) throw new Error('This Tutor conversation is unavailable.');
          const history = await getConversationMessages(chat.id, controller.signal);
          if (controller.signal.aborted) return;
          setMessages(history);
          setActiveConversation(chat.id);
          setSelectedDocs(chat.document_ids);
          setMode(conversationMode(chat));
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load tutor.');
          setInitializationFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          requestInFlight.current = false;
          setAction(null);
        }
      }
    }
    void initialize();
    return () => controller.abort();
  }, [linkedConversation, learningTopic, loadVersion]);

  function isCurrent() {
    return mounted.current && api.getSession().student?.id === student.id;
  }

  async function runAction(nextAction: TutorAction, operation: () => Promise<void>) {
    if (requestInFlight.current || !isCurrent()) return;
    requestInFlight.current = true;
    setAction(nextAction);
    setError('');
    try {
      await operation();
    } catch (err) {
      if (isCurrent()) setError(err instanceof Error ? err.message : 'The Tutor request could not be completed.');
    } finally {
      requestInFlight.current = false;
      if (isCurrent()) {
        setPendingQuestion('');
        setAction(null);
      }
    }
  }

  function retryInitialization() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setError('');
    setInitializationFailed(false);
    setAction('initializing');
    setLoadVersion(version => version + 1);
  }

  function closeSidebar() {
    setSidebarOpen(false);
    requestAnimationFrame(() => sidebarToggle.current?.focus());
  }

  function showMaterials() {
    setTab('materials');
    setSidebarOpen(true);
  }

  function changeMode(nextMode: TutorMode) {
    if (!canChangeMode(activeConversation, busy) || requestInFlight.current) return;
    setMode(nextMode);
    setError('');
    if (nextMode === 'documents') showMaterials();
  }

  function choosePrompt(value: string) {
    if (busy || requestInFlight.current) return;
    setQuestion(value.slice(0, maximumQuestionLength));
    requestAnimationFrame(() => composerRef.current?.focus({ preventScroll: true }));
  }

  function handleUpload(files: File[]) {
    if (!files.length) return;
    void runAction('uploading', async () => {
      const result = await uploadDocuments(files);
      if (!isCurrent()) return;
      const refreshed = await getDocuments();
      if (!isCurrent()) return;
      setDocuments(refreshed);
      if (result.errors.length) setError(result.errors.map(item => `${item.filename}: ${item.error}`).join('\n'));
    });
  }

  function toggleDocument(document: StudyDocument) {
    setSelectedDocs(previous => toggleDocumentSelection(document, previous, mode, activeConversation, busy || requestInFlight.current));
  }

  function handleDeleteDocument(id: string) {
    if (busy || requestInFlight.current || (activeConversation && selectedDocs.includes(id)) || !window.confirm('Delete this document?')) return;
    void runAction('deleting-document', async () => {
      await deleteDocument(id);
      if (!isCurrent()) return;
      setDocuments(previous => previous.filter(document => document.id !== id));
      setSelectedDocs(previous => previous.filter(documentId => documentId !== id));
    });
  }

  function resetChat() {
    setActiveConversation(null);
    setMessages([]);
    setSelectedDocs([]);
    setQuestion('');
    setPendingQuestion('');
    setError('');
  }

  function startNewChat() {
    if (busy || requestInFlight.current) return;
    resetChat();
    setTab('conversations');
    if (compact) closeSidebar();
  }

  function openConversation(chat: Conversation) {
    void runAction('opening', async () => {
      const history = await getConversationMessages(chat.id);
      if (!isCurrent()) return;
      setMessages(history);
      setActiveConversation(chat.id);
      setSelectedDocs(chat.document_ids);
      setMode(conversationMode(chat));
      if (compact) closeSidebar();
    });
  }

  function handleDeleteConversation(id: string) {
    if (busy || requestInFlight.current || !window.confirm('Delete this conversation?')) return;
    void runAction('deleting-conversation', async () => {
      await deleteConversation(id);
      if (!isCurrent()) return;
      setConversations(previous => previous.filter(chat => chat.id !== id));
      if (activeConversation === id) resetChat();
    });
  }

  function handleSend() {
    const text = question.trim();
    if (!canSendQuestion(question, mode, selectedDocs, busy) || requestInFlight.current) return;
    setPendingQuestion(text);
    void runAction('sending', async () => {
      let conversationId = activeConversation;
      if (!conversationId) {
        const documentIds = mode === 'documents' ? selectedDocs : [];
        const chat = learningTopic
          ? await coursesApi.topicTutor(learningTopic.courseId, learningTopic.topicId, documentIds)
          : await createConversation(documentIds, mode === 'documents' ? 'Study materials chat' : 'General Tutor chat');
        if (!isCurrent()) return;
        if (learningTopic) setTopicChatId(chat.id);
        conversationId = chat.id;
        setActiveConversation(chat.id);
        setConversations(previous => previous.some(item => item.id === chat.id) ? previous : [chat, ...previous]);
      }
      await sendMessage(conversationId, text);
      if (!isCurrent()) return;
      setQuestion('');
      setAction('refreshing');
      try {
        const history = await getConversationMessages(conversationId);
        if (!isCurrent()) return;
        // The server supplies the persisted order, including historical timestamp ties.
        setMessages(history);
        setPendingQuestion('');
        const chats = await getConversations();
        if (isCurrent()) setConversations(chats);
      } catch {
        if (isCurrent()) setError('Your question was sent. Reopen the conversation to refresh its saved history.');
      }
    });
  }

  return <div className="tutor-workspace" data-sidebar-open={sidebarOpen} onKeyDown={event => {
    if (event.key === 'Escape' && compact && sidebarOpen) closeSidebar();
  }}>
    {compact && sidebarOpen && <button type="button" className="tutor-sidebar-backdrop" aria-label="Close Tutor sidebar" onClick={closeSidebar} />}
    <div className="tutor-sidebar-shell" ref={sidebarShell} hidden={!sidebarOpen}>
      <TutorSidebar tab={tab} onTab={setTab} conversations={conversations} documents={documents} activeConversation={activeConversation} selectedDocs={selectedDocs} mode={mode} busy={busy} uploading={action === 'uploading'} loading={action === 'initializing'} onClose={closeSidebar} onNew={startNewChat} onOpen={openConversation} onDeleteConversation={handleDeleteConversation} onUpload={handleUpload} onToggleDocument={toggleDocument} onDeleteDocument={handleDeleteDocument} />
    </div>
    <section className="tutor-chat-panel" aria-label="Tutor chat" inert={compact && sidebarOpen}>
      <header className="tutor-chat-header">
        <div className="tutor-header-row">
          <div className="flex min-w-0 items-center gap-3">
            {!sidebarOpen && <button type="button" ref={sidebarToggle} className="tutor-icon-button" aria-label="Open Tutor sidebar" aria-controls="tutor-workspace-sidebar" aria-expanded={sidebarOpen} title="Open Tutor sidebar" onClick={() => setSidebarOpen(true)}><PanelLeftOpen size={21} aria-hidden="true" /></button>}
            <TutorMark />
            <div className="min-w-0"><h1 className="font-headline-md text-2xl font-bold tracking-tight">AI Tutor</h1>{activeChat && <p className="tutor-active-title text-sm text-text-secondary" title={activeChat.title}>{activeChat.title}</p>}</div>
          </div>
          {!sidebarOpen && <button type="button" className="tutor-header-new" aria-label="New Conversation" disabled={busy} onClick={startNewChat}><Plus size={17} aria-hidden="true" /><span>New Conversation</span></button>}
        </div>
        {learningTopic && <div className="tutor-topic-return"><Link to={roadmapTopicLink(learningTopic)} className="font-semibold underline">Return to roadmap</Link>{topicTitle && (!activeConversation || activeConversation === topicChatId) && <span className="wrap-break-word text-text-secondary">{topicTitle}</span>}</div>}
        <TutorModeSelector mode={mode} locked={!canChangeMode(activeConversation, busy)} activeConversation={activeConversation} onMode={changeMode} />
      </header>
      {error && <div role="alert" className="tutor-error"><p className="whitespace-pre-wrap wrap-break-word">{error}</p>{initializationFailed && <button type="button" className="tutor-text-button" disabled={busy} onClick={retryInitialization}>Retry loading workspace</button>}</div>}
      <div className="tutor-chat-scroll" ref={historyRef} aria-label="Conversation messages">
        <div className="tutor-chat-content">
          {welcome && <TutorWelcome name={student.name} mode={mode} topics={topics} selectedCount={selectedDocs.length} disabled={busy} onPrompt={choosePrompt} onMaterials={showMaterials} />}
          {activeConversation && !messages.length && !pendingQuestion && !busy && <p className="tutor-empty-conversation">Ask a question to continue this conversation.</p>}
          {messages.map(message => <TutorMessageView message={message} studentName={student.name} key={message.id} />)}
          {pendingQuestion && <TutorPendingMessage question={pendingQuestion} studentName={student.name} />}
          {action && <TutorThinking message={actionMessage(action, mode)} />}
          {!busy && messages.at(-1)?.role === 'assistant' && <section className="tutor-follow-up" aria-label="Follow-up suggestions"><p className="text-sm font-semibold text-text-secondary">Continue exploring</p><div className="tutor-prompt-list">{followUpSuggestions(mode).map(prompt => <button key={prompt} type="button" onClick={() => choosePrompt(prompt)}>{prompt}</button>)}</div></section>}
        </div>
      </div>
      <TutorComposer question={question} mode={mode} documents={documents} selectedDocs={selectedDocs} busy={busy} composerRef={composerRef} onChange={setQuestion} onSend={handleSend} onMaterials={showMaterials} />
    </section>
  </div>;
}
