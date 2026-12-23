import { useState } from 'react';
import { Check, ChevronDown, FileCode, FileSpreadsheet, FileText, FolderOpen, MessageSquare, PanelLeftClose, Plus, Presentation, Search, Trash2, Upload } from 'lucide-react';
import type { Conversation, StudyDocument } from '../../types/tutor';
import { canSelectDocument, conversationMode, filterConversations, maximumDocuments } from './workspace';
import type { TutorMode } from './workspace';
import { LoadingState } from '../ui/LoadingState';

export type TutorTab = 'conversations' | 'materials';
const acceptedFiles = '.pdf,.docx,.pptx,.xlsx,.csv,.txt,.md,.py,.java,.c,.cpp,.js,.ts,.sql,.html,.css,.json';

function documentIcon(document: StudyDocument) {
  const extension = document.filename.split('.').pop()?.toLowerCase();
  if (extension === 'pptx') return <Presentation size={20} aria-hidden="true" />;
  if (extension === 'xlsx' || extension === 'csv') return <FileSpreadsheet size={20} aria-hidden="true" />;
  if (['py', 'java', 'c', 'cpp', 'js', 'ts', 'sql', 'html', 'css', 'json'].includes(extension ?? '')) return <FileCode size={20} aria-hidden="true" />;
  return <FileText size={20} aria-hidden="true" />;
}

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentCard({ document, selected, selectable, disabledDelete, onToggle, onDelete }: {
  document: StudyDocument; selected: boolean; selectable: boolean; disabledDelete: boolean; onToggle: () => void; onDelete: () => void;
}) {
  return <div className="tutor-document" data-selected={selected}>
    <label className="tutor-document-main">
      <input type="checkbox" disabled={!selectable} checked={selected} onChange={onToggle} aria-label={document.filename} />
      <span className="tutor-file-icon">{documentIcon(document)}</span>
      <span className="tutor-document-info">
        <span className="tutor-document-name" title={document.filename}>{document.filename}</span>
        <span className="tutor-document-meta">{Number.isFinite(document.file_size) && document.file_size >= 0 ? fileSize(document.file_size) : ''}{document.file_type ? ` · ${document.file_type}` : ''}</span>
        <span className="tutor-document-status" data-status={document.status}>{document.status === 'ready' && <Check size={12} aria-hidden="true" />}{document.status}</span>
      </span>
    </label>
    <button type="button" className="tutor-icon-button tutor-delete" disabled={disabledDelete} aria-label={`Delete document ${document.filename}`} title="Delete document" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /></button>
  </div>;
}

export function TutorSidebar({ tab, onTab, conversations, documents, activeConversation, selectedDocs, mode, busy, uploading, loading, onClose, onNew, onOpen, onDeleteConversation, onUpload, onToggleDocument, onDeleteDocument }: {
  tab: TutorTab; onTab: (tab: TutorTab) => void; conversations: Conversation[]; documents: StudyDocument[];
  activeConversation: string | null; selectedDocs: string[]; mode: TutorMode; busy: boolean; uploading: boolean; loading: boolean;
  onClose: () => void; onNew: () => void; onOpen: (chat: Conversation) => void; onDeleteConversation: (id: string) => void;
  onUpload: (files: File[]) => void; onToggleDocument: (document: StudyDocument) => void; onDeleteDocument: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [dragging, setDragging] = useState(false);
  const filtered = filterConversations(conversations, search);
  return <aside id="tutor-workspace-sidebar" aria-label="Tutor workspace sidebar" className="tutor-sidebar">
    <div className="tutor-sidebar-heading"><div><h2 className="font-bold">Study workspace</h2><p className="text-xs text-text-secondary">Chats and study materials</p></div><button type="button" className="tutor-icon-button" aria-label="Collapse Tutor sidebar" title="Collapse sidebar" onClick={onClose}><PanelLeftClose size={20} aria-hidden="true" /></button></div>
    <button type="button" className="tutor-new-chat" disabled={busy} onClick={() => { setSearch(''); onNew(); }}><Plus size={19} aria-hidden="true" /> New Conversation</button>
    <div role="group" aria-label="Tutor sidebar sections" className="tutor-sidebar-tabs">
      <button type="button" aria-pressed={tab === 'conversations'} onClick={() => onTab('conversations')}><MessageSquare size={16} aria-hidden="true" /> Conversations</button>
      <button type="button" aria-pressed={tab === 'materials'} onClick={() => onTab('materials')}><FolderOpen size={16} aria-hidden="true" /> Study Materials</button>
    </div>
    <div className="tutor-sidebar-content">
      {tab === 'conversations' ? <>
        <label className="tutor-search"><Search size={17} aria-hidden="true" /><input aria-label="Search conversations" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search conversations" /></label>
        {loading ? <LoadingState>Loading conversations</LoadingState> : filtered.length ? <ul className="tutor-conversation-list">{filtered.map(chat => <li key={chat.id} className="tutor-conversation" data-active={chat.id === activeConversation}>
          <button type="button" className="tutor-conversation-open" disabled={busy} aria-current={chat.id === activeConversation ? 'true' : undefined} onClick={() => onOpen(chat)}><span className="tutor-conversation-icon"><MessageSquare size={17} aria-hidden="true" /></span><span className="min-w-0"><span className="tutor-conversation-title" title={chat.title}>{chat.title}</span><span className="text-xs text-text-secondary">{conversationMode(chat) === 'documents' ? 'Study materials' : 'General Tutor'}</span></span></button>
          <button type="button" className="tutor-icon-button tutor-delete" disabled={busy} onClick={() => onDeleteConversation(chat.id)} title="Delete conversation" aria-label={`Delete conversation ${chat.title}`}><Trash2 size={16} aria-hidden="true" /></button>
        </li>)}</ul> : <div className="tutor-sidebar-empty"><MessageSquare size={25} aria-hidden="true" /><p className="font-semibold">{search.trim() ? 'No matching conversations' : 'No conversations yet'}</p><p className="text-sm text-text-secondary">{search.trim() ? 'Try a different search.' : 'Start a conversation to save it here.'}</p></div>}
      </> : <>
        <label className="tutor-dropzone" data-dragging={dragging} data-disabled={busy}
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) onUpload(Array.from(event.dataTransfer.files)); }}>
          {uploading ? <LoadingState>Processing study materials</LoadingState> : <><span className="tutor-upload-icon"><Upload size={23} aria-hidden="true" /></span><span className="font-semibold">Upload study materials</span><span className="text-xs text-text-secondary">Drop files here or browse</span></>}
          <input type="file" multiple disabled={busy} aria-label="Upload study materials" className="sr-only" accept={acceptedFiles} onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; onUpload(files); }} />
        </label>
        <div className="tutor-material-count"><span className="font-semibold">{documents.length} {documents.length === 1 ? 'document' : 'documents'}</span><span className="text-xs text-text-secondary">{mode === 'documents' ? `${selectedDocs.length}/${maximumDocuments} documents selected` : 'General Tutor mode'}</span></div>
        <p className="mb-3 text-xs text-text-secondary">{activeConversation ? 'Document selection is fixed for this conversation.' : mode === 'general' ? 'Switch to Study materials chat to select documents.' : 'Choose up to five ready documents.'}</p>
        {loading ? <LoadingState>Loading study materials</LoadingState> : documents.length ? <div className="space-y-2">{documents.map(document => <DocumentCard key={document.id} document={document} selected={mode === 'documents' && selectedDocs.includes(document.id)} selectable={canSelectDocument(document, selectedDocs, mode, activeConversation, busy)} disabledDelete={busy || Boolean(activeConversation && selectedDocs.includes(document.id))} onToggle={() => onToggleDocument(document)} onDelete={() => onDeleteDocument(document.id)} />)}</div> : <div className="tutor-sidebar-empty"><FolderOpen size={25} aria-hidden="true" /><p className="font-semibold">No study materials yet</p><p className="text-sm text-text-secondary">Upload notes, PDFs, slides, spreadsheets or supported text files.</p></div>}
        {mode !== 'documents' && <p className="mt-4 flex items-center gap-1 text-xs text-text-secondary"><ChevronDown size={14} aria-hidden="true" /> Use Study materials chat for grounded answers.</p>}
      </>}
    </div>
  </aside>;
}
