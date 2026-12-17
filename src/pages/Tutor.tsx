import { useEffect, useMemo, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { roadmapTopicLink, topicReference } from "../components/learning/topicLinks";
import type { TopicReference } from "../components/learning/topicLinks";
import { coursesApi } from "../services/api";

import {
  Upload,
  Plus,
  Send,
  Trash2,
  FileText,
  MessageSquare,
  Loader2
} from "lucide-react";


import {
  uploadDocuments,
  getDocuments,
  deleteDocument,
  createConversation,
  getConversations,
  getConversationMessages,
  deleteConversation,
  sendMessage
} from "../services/tutorApi";

import type {
  StudyDocument,
  Conversation,
  TutorMessage
} from "../types/tutor";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type TutorMode = "general" | "documents";

export default function Tutor() {
  const [params] = useSearchParams();
  const linkedConversation = params.get("conversation");
  const courseId = params.get("course");
  const topicId = params.get("topicId");
  const learningTopic = useMemo(() => topicReference(courseId, topicId), [courseId, topicId]);
  return <TutorWorkspace key={JSON.stringify([linkedConversation, learningTopic])}
    linkedConversation={linkedConversation} learningTopic={learningTopic} />;
}

function TutorWorkspace({ linkedConversation, learningTopic }: {
  linkedConversation: string | null; learningTopic: TopicReference | null;
}) {

  const [documents, setDocuments] =
    useState<StudyDocument[]>([]);

  const [conversations, setConversations] =
    useState<Conversation[]>([]);

  const [messages, setMessages] =
    useState<TutorMessage[]>([]);

  const [selectedDocs, setSelectedDocs] =
    useState<string[]>([]);

  const [activeConversation, setActiveConversation] =
    useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<TutorMode>("general");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [topicTitle, setTopicTitle] = useState("");
  const [topicChatId, setTopicChatId] = useState<string | null>(null);

  const busy = loading || uploading;

  const chatEndRef = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

    useEffect(() => {
    chatEndRef.current?.scrollIntoView({
        behavior: "smooth"
    });
    }, [messages, loading]);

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
        if (topic?.kind === "topic") setTopicTitle(topic.title);
        if (linkedConversation) {
          const chat = chats.find(item => item.id === linkedConversation);
          if (!chat) throw new Error("This Tutor conversation is unavailable.");
          const history = await getConversationMessages(chat.id, controller.signal);
          if (controller.signal.aborted) return;
          setMessages(history);
          setActiveConversation(chat.id);
          setSelectedDocs(chat.document_ids);
          setMode(chat.document_ids.length ? "documents" : "general");
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load tutor.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void initialize();
    return () => controller.abort();
  }, [linkedConversation, learningTopic]);

    async function handleUpload(files: File[]) {

    if (!files.length || busy) return;

    setUploading(true);
    setError("");

    try {
      const result = await uploadDocuments(files);

      setDocuments(await getDocuments());

      if (result.errors.length) {
        setError(
          result.errors
            .map(e => `${e.filename}: ${e.error}`)
            .join("\n")
        );
      }

    } catch (err) {
      setError(String(err));

    } finally {
      setUploading(false);
    }
  }


  function toggleDocument(id: string) {

    if (mode !== "documents" || activeConversation || busy) return;

    setSelectedDocs(prev => {

      if (prev.includes(id)) {
        return prev.filter(docId => docId !== id);
      }

      if (prev.length >= 5) return prev;

      return [...prev, id];
    });
  }


  async function handleDeleteDocument(id: string) {

    if (busy || !window.confirm("Delete this document?")) {
      return;
    }

    setLoading(true);

    try {
      await deleteDocument(id);

      setDocuments(prev =>
        prev.filter(doc => doc.id !== id)
      );

      setSelectedDocs(prev =>
        prev.filter(docId => docId !== id)
      );

    } catch (err) {
      setError(String(err));

    } finally {
      setLoading(false);
    }
  }

    function startNewChat() {

    if (busy) return;

    setActiveConversation(null);
    setMessages([]);
    setSelectedDocs([]);
    setQuestion("");
    setError("");
  }


  async function openConversation(chat: Conversation) {

    if (busy) return;

    setLoading(true);
    setError("");

    try {
      const history =
        await getConversationMessages(chat.id);

      setMessages(history);
      setActiveConversation(chat.id);
      setSelectedDocs(chat.document_ids);
      setMode(chat.document_ids.length ? "documents" : "general");

    } catch (err) {
      setError(String(err));

    } finally {
      setLoading(false);
    }
  }


  async function handleDeleteConversation(id: string) {

    if (busy || !window.confirm("Delete this conversation?")) {
      return;
    }

    setLoading(true);

    try {
      await deleteConversation(id);

      setConversations(prev =>
        prev.filter(chat => chat.id !== id)
      );

      if (activeConversation === id) {
        startNewChat();
      }

    } catch (err) {
      setError(String(err));

    } finally {
      setLoading(false);
    }
  }

    async function handleSend() {

    const text = question.trim();

    if (!text || busy || sending.current) return;

    if (mode === "documents" && !selectedDocs.length) {
      setError("Select at least one study document.");
      return;
    }

    sending.current = true;
    setLoading(true);
    setError("");

    try {
      let conversationId = activeConversation;

      if (!conversationId) {

        const documentIds = mode === "documents" ? selectedDocs : [];
        const chat = learningTopic
          ? await coursesApi.topicTutor(learningTopic.courseId, learningTopic.topicId, documentIds)
          : await createConversation(documentIds, mode === "documents" ? "Study materials chat" : "General Tutor chat");
        if (learningTopic) setTopicChatId(chat.id);

        conversationId = chat.id;

        setActiveConversation(chat.id);
      }

      await sendMessage(conversationId, text);

      setQuestion("");

      const history =
        await getConversationMessages(conversationId);

      setMessages(history);

      setConversations(await getConversations());

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate answer."
      );

    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

    return (
    <div className="flex flex-col gap-4 p-4 lg:h-[calc(100vh-100px)] lg:flex-row">

      {/* Tutor Sidebar */}

      <aside className="order-2 shrink-0 overflow-y-auto rounded-xl border border-border-subtle bg-surface-card p-4 lg:order-none lg:w-64 xl:w-72">

        <button
          onClick={startNewChat}
          disabled={busy}
          className="flex w-full items-center
                     justify-center gap-2 rounded-lg
                     bg-primary-navy p-3 text-white"
        >
          <Plus size={18} />
          New Chat
        </button>

        <h3 className="mb-3 mt-6 text-xs
                       font-semibold uppercase
                       text-text-secondary">
          Recent Conversations
        </h3>

        {conversations.map(chat => (
          <div
            key={chat.id}
            className="mb-2 flex items-center gap-2
                       rounded-lg border border-border-subtle p-2"
          >
            <MessageSquare size={16} />

            <button
              disabled={busy}
              onClick={() => openConversation(chat)}
              className="flex-1 truncate text-left text-sm"
            >
              {chat.title}
              <span className="block text-xs text-text-secondary">{chat.document_ids.length ? "Study materials" : "General Tutor"}</span>
            </button>

            <button
              disabled={busy}
              onClick={() =>
                handleDeleteConversation(chat.id)
              }
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}

        <h3 className="mb-3 mt-6 text-xs
                       font-semibold uppercase
                       text-text-secondary">
          Study Materials
        </h3>

        <label className="flex cursor-pointer
                          flex-col items-center
                          gap-2 rounded-lg
                          border border-dashed border-input-border p-4">

          {uploading
            ? <Loader2 className="animate-spin" />
            : <Upload size={22} />
          }

          <span className="text-sm">
            {uploading ? "Processing..." : "Upload Files"}
          </span>

          <input
            type="file"
            multiple
            disabled={busy}
            className="hidden"
            accept=".pdf,.docx,.pptx,.xlsx,.csv,.txt,.md,.py,.java,.c,.cpp,.js,.ts,.sql,.html,.css,.json"
            onChange={e => {
              const files = Array.from(
                e.target.files || []
              );

              e.target.value = "";

              handleUpload(files);
            }}
          />

        </label>

        <p className="my-3 text-xs text-text-secondary">
          {mode === "documents" ? `${selectedDocs.length}/5 documents selected` : "Switch to Study materials chat to select documents."}
        </p>

        {documents.map(doc => (
          <div
            key={doc.id}
            className="mb-2 flex items-center
                       gap-2 rounded-lg border border-border-subtle p-2"
          >

            <input
              type="checkbox"
              disabled={
                busy ||
                mode !== "documents" ||
                !!activeConversation ||
                doc.status !== "ready"
              }
              checked={selectedDocs.includes(doc.id)}
              onChange={() => toggleDocument(doc.id)}
              aria-label={doc.filename}
            />

            <FileText size={16} />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                {doc.filename}
              </p>

              <p className="text-xs text-text-secondary">
                {doc.status}
              </p>
            </div>

            <button
              disabled={
                    busy ||
                    (
                        !!activeConversation &&
                        selectedDocs.includes(doc.id)
                    )
                }
              onClick={() =>
                handleDeleteDocument(doc.id)
              }
            >
              <Trash2 size={15} />
            </button>

          </div>
        ))}

      </aside>


      {/* Main Chat Area */}

      <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-border-subtle bg-surface-card" aria-label="Tutor chat">

        <header className="border-b border-border-subtle p-4">
          <h1 className="text-xl font-semibold">
            AI Tutor
          </h1>
          {learningTopic && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <Link to={roadmapTopicLink(learningTopic)} className="font-semibold underline">Return to roadmap</Link>
            {topicTitle && (!activeConversation || activeConversation === topicChatId) && (
              <span className="wrap-break-word text-text-secondary">{topicTitle}</span>
            )}
          </div>}

          <fieldset className="mt-3 flex flex-wrap gap-2" disabled={busy || activeConversation !== null}>
            <legend className="sr-only">Tutor mode</legend>
            {([["general", "General AI Tutor"], ["documents", "Study materials chat"]] as const).map(([value, label]) => (
              <label key={value} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${mode === value ? "border-copper bg-surface-subtle font-semibold" : "border-border-subtle"}`}>
                <input type="radio" name="tutor-mode" checked={mode === value} onChange={() => { setMode(value); setError(""); }} />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="mt-2 text-sm text-text-secondary">
            {mode === "general"
              ? "AI-generated explanations without study documents."
              : "Answers grounded in your selected study materials, with references when available."}
          </p>
        </header>

        {error && (
          <div role="alert" className="m-4 whitespace-pre-wrap
                          rounded-lg bg-error-container
                          p-3 text-sm text-error">
            {error}
          </div>
        )}

        <div className="min-h-40 flex-1 overflow-y-auto p-4 sm:p-6">

          {messages.length === 0 && (
            <div className="flex h-full flex-col
                            items-center justify-center
                            text-center">

              <h2 className="text-2xl font-semibold">
                What would you like to learn?
              </h2>

              <p className="mt-2 text-text-secondary">
                {mode === "general" ? "Ask about a concept you want to understand." : "Upload or select ready study materials to begin."}
              </p>

            </div>
          )}

          {messages.map(message => (
            <div
              key={message.id}
              className={`mb-5 flex ${
                message.role === "user"
                  ? "justify-end"
                  : "justify-start"
              }`}
            >

              <div
                className={`max-w-[85%] rounded-xl p-4 ${
                  message.role === "user"
                    ? "bg-primary-navy text-white"
                    : "bg-surface-subtle"
                }`}
              >

                {message.role === "assistant" ? (
                    <div className="tutor-markdown break-words">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                        </ReactMarkdown>
                    </div>
                    ) : (
                    <p className="whitespace-pre-wrap break-words">
                        {message.content}
                    </p>
                )}

                {!!message.sources.length && (
                  <div className="mt-4 border-t border-border-subtle pt-3">

                    <p className="mb-2 text-xs font-semibold">
                      Retrieved Sources
                    </p>

                    {message.sources.map((source, i) => (
                      <p
                        key={i}
                        className="text-xs text-text-secondary"
                      >
                        [{source.reference}] {source.source}

                        {source.page
                          ? ` — Page ${source.page}`
                          : ""}

                        {source.slide
                          ? ` — Slide ${source.slide}`
                          : ""}

                        {source.sheet
                          ? ` — Sheet ${source.sheet}`
                          : ""}
                      </p>
                    ))}

                  </div>
                )}

              </div>
            </div>
          ))}

          {loading && (
            <div role="status" className="flex items-center gap-2
                            text-sm text-text-secondary">
              <Loader2
                size={18}
                className="animate-spin"
              />
              Processing your request...
            </div>
          )}

        <div ref={chatEndRef} />

        </div>

        {/* Question Input */}

        <form
          className="flex gap-3 border-t border-border-subtle p-4"
          onSubmit={e => {
            e.preventDefault();
            handleSend();
          }}
        >

          <input
            value={question}
            maxLength={2000}
            onChange={e => setQuestion(e.target.value)}
            aria-label="Ask the AI Tutor"
            placeholder={mode === "general" ? "Ask a learning question…" : "Ask about your study materials…"}
            className="min-w-0 flex-1 rounded-lg border border-input-border
                       bg-transparent p-3 outline-none"
          />

          <button
            type="submit"
            aria-label="Send question"
            disabled={busy || !question.trim() || (mode === "documents" && !selectedDocs.length)}
            className="rounded-lg bg-copper
                       px-5 text-white
                       disabled:opacity-50"
          >
            <Send size={20} />
          </button>

        </form>

      </section>
    </div>
  );
}
