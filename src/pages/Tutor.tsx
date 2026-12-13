import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";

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


export default function Tutor() {
  const [params] = useSearchParams();
  const linkedConversation = params.get("conversation");
  return <TutorWorkspace key={linkedConversation ?? ""} linkedConversation={linkedConversation} />;
}

function TutorWorkspace({ linkedConversation }: { linkedConversation: string | null }) {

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
  const [loading, setLoading] = useState(Boolean(linkedConversation));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const busy = loading || uploading;

  const chatEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
    chatEndRef.current?.scrollIntoView({
        behavior: "smooth"
    });
    }, [messages, loading]);

  useEffect(() => {
    const controller = new AbortController();
    async function initialize() {
      try {
        const [docs, chats] = await Promise.all([
          getDocuments(controller.signal),
          getConversations(controller.signal)
        ]);
        if (controller.signal.aborted) return;
        setDocuments(docs);
        setConversations(chats);
        if (linkedConversation) {
          const chat = chats.find(item => item.id === linkedConversation);
          if (!chat) throw new Error("This Tutor conversation is unavailable.");
          const history = await getConversationMessages(chat.id, controller.signal);
          if (controller.signal.aborted) return;
          setMessages(history);
          setActiveConversation(chat.id);
          setSelectedDocs(chat.document_ids);
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load tutor.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void initialize();
    return () => controller.abort();
  }, [linkedConversation]);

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

    if (activeConversation || busy) return;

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

    if (!text || busy) return;

    if (!selectedDocs.length) {
      setError("Select at least one study document.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      let conversationId = activeConversation;

      if (!conversationId) {

        const chat = await createConversation(
          selectedDocs
        );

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
      setLoading(false);
    }
  }

    return (
    <div className="flex h-[calc(100vh-100px)]
                    gap-4 p-4">

      {/* Tutor Sidebar */}

      <aside className="w-72 shrink-0 overflow-y-auto
                        rounded-xl border p-4
                        bg-white dark:bg-slate-900">

        <button
          onClick={startNewChat}
          disabled={busy}
          className="flex w-full items-center
                     justify-center gap-2 rounded-lg
                     bg-[#142B44] p-3 text-white"
        >
          <Plus size={18} />
          New Chat
        </button>

        <h3 className="mb-3 mt-6 text-xs
                       font-semibold uppercase
                       text-gray-500">
          Recent Conversations
        </h3>

        {conversations.map(chat => (
          <div
            key={chat.id}
            className="mb-2 flex items-center gap-2
                       rounded-lg border p-2"
          >
            <MessageSquare size={16} />

            <button
              disabled={busy}
              onClick={() => openConversation(chat)}
              className="flex-1 truncate text-left text-sm"
            >
              {chat.title}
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
                       text-gray-500">
          Study Materials
        </h3>

        <label className="flex cursor-pointer
                          flex-col items-center
                          gap-2 rounded-lg
                          border border-dashed p-4">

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

        <p className="my-3 text-xs text-gray-500">
          {selectedDocs.length}/5 documents selected
        </p>

        {documents.map(doc => (
          <div
            key={doc.id}
            className="mb-2 flex items-center
                       gap-2 rounded-lg border p-2"
          >

            <input
              type="checkbox"
              disabled={
                busy ||
                !!activeConversation ||
                doc.status !== "ready"
              }
              checked={selectedDocs.includes(doc.id)}
              onChange={() => toggleDocument(doc.id)}
            />

            <FileText size={16} />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                {doc.filename}
              </p>

              <p className="text-xs text-gray-500">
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

      <main className="flex min-w-0 flex-1
                       flex-col rounded-xl border
                       bg-white dark:bg-slate-900">

        <header className="border-b p-4">
          <h1 className="text-xl font-semibold">
            AI Tutor
          </h1>

          <p className="text-sm text-gray-500">
            Learn from your uploaded study materials
          </p>
        </header>

        {error && (
          <div className="m-4 whitespace-pre-wrap
                          rounded-lg bg-red-50
                          p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">

          {messages.length === 0 && (
            <div className="flex h-full flex-col
                            items-center justify-center
                            text-center">

              <MessageSquare
                size={42}
                className="mb-4 text-[#B37C50]"
              />

              <h2 className="text-2xl font-semibold">
                What would you like to learn?
              </h2>

              <p className="mt-2 text-gray-500">
                Upload and select your study materials
                to begin.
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
                    ? "bg-[#142B44] text-white"
                    : "bg-gray-100 dark:bg-slate-800"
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
                  <div className="mt-4 border-t pt-3">

                    <p className="mb-2 text-xs font-semibold">
                      Retrieved Sources
                    </p>

                    {message.sources.map((source, i) => (
                      <p
                        key={i}
                        className="text-xs text-gray-500"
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
            <div className="flex items-center gap-2
                            text-sm text-gray-500">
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
          className="flex gap-3 border-t p-4"
          onSubmit={e => {
            e.preventDefault();
            handleSend();
          }}
        >

          <input
            value={question}
            maxLength={2000}
            onChange={e => setQuestion(e.target.value)}
            placeholder="Ask about your study materials..."
            className="flex-1 rounded-lg border
                       bg-transparent p-3 outline-none"
          />

          <button
            type="submit"
            disabled={busy || !question.trim()}
            className="rounded-lg bg-[#B37C50]
                       px-5 text-white
                       disabled:opacity-50"
          >
            <Send size={20} />
          </button>

        </form>

      </main>
    </div>
  );
}
