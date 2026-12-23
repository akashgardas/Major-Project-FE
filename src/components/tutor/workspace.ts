import type { Conversation, StudyDocument } from '../../types/tutor';

export type TutorMode = 'general' | 'documents';
export type TutorActivity = { title: string; description: string; prompt: string };
export const maximumDocuments = 5;
export const maximumQuestionLength = 2000;

export function conversationMode(conversation: Conversation): TutorMode {
  return conversation.document_ids.length ? 'documents' : 'general';
}

export function filterConversations(conversations: Conversation[], query: string) {
  const search = query.trim().toLocaleLowerCase();
  return conversations.filter(chat => chat.title.toLocaleLowerCase().includes(search));
}

export function canChangeMode(activeConversation: string | null, busy: boolean) {
  return !activeConversation && !busy;
}

export function canSelectDocument(document: StudyDocument, selected: string[], mode: TutorMode, activeConversation: string | null, busy: boolean) {
  return canChangeMode(activeConversation, busy) && mode === 'documents' && document.status === 'ready'
    && (selected.includes(document.id) || selected.length < maximumDocuments);
}

export function toggleDocumentSelection(document: StudyDocument, selected: string[], mode: TutorMode, activeConversation: string | null, busy: boolean) {
  if (!canSelectDocument(document, selected, mode, activeConversation, busy)) return selected;
  return selected.includes(document.id) ? selected.filter(id => id !== document.id) : [...selected, document.id];
}

export function canSendQuestion(question: string, mode: TutorMode, selected: string[], busy: boolean) {
  return !busy && Boolean(question.trim()) && question.length <= maximumQuestionLength
    && (mode === 'general' || selected.length > 0);
}

export function shouldSendOnEnter(event: { key: string; shiftKey: boolean; isComposing: boolean; keyCode: number }) {
  return event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}

export function learningSuggestions(topic: string, interests: string[] | null, courseSubjects: string[]) {
  const candidates = [topic, ...courseSubjects, ...(interests ?? [])].map(value => value.trim()).filter(Boolean);
  return candidates.filter((value, index) => candidates.findIndex(other => other.toLocaleLowerCase() === value.toLocaleLowerCase()) === index)
    .filter(value => value.length <= 300).slice(0, 3);
}

export function tutorActivities(mode: TutorMode, topic?: string): TutorActivity[] {
  if (mode === 'documents') return [
    { title: 'Summarize My Notes', description: 'Find the main ideas in your materials.', prompt: 'Summarize my selected study materials into clear, concise notes. Include references to the relevant sections.' },
    { title: 'Extract Key Concepts', description: 'Identify concepts worth remembering.', prompt: 'Extract the key concepts and definitions from my selected study materials, and explain how they connect.' },
    { title: 'Explain This Material', description: 'Work through difficult sections.', prompt: 'Explain the difficult concepts in my selected study materials step by step, with references where available.' },
    { title: 'Prepare for Revision', description: 'Build a focused revision checklist.', prompt: 'Create a revision checklist and practice questions based on my selected study materials.' },
  ];
  const subject = topic || 'a concept I am studying';
  return [
    { title: 'Explain a Concept', description: 'Break down a difficult subject.', prompt: `Explain ${subject} step by step in clear, simple language.` },
    { title: 'Learn Through Examples', description: 'Connect theory and practical examples.', prompt: `Help me understand ${subject} through practical examples, progressing from simple to challenging.` },
    { title: 'Clear My Doubts', description: 'Work through questions and misconceptions.', prompt: `Help me identify and clear up common misconceptions about ${subject}.` },
    { title: 'Test My Understanding', description: 'Practise with guided questions.', prompt: `Test my understanding of ${subject} with one question at a time and explain the answers after I respond.` },
  ];
}

export function followUpSuggestions(mode: TutorMode) {
  return mode === 'documents' ? [
    'Summarize the key points.', 'Which parts of my material should I review?', 'Create practice questions from the material.'
  ] : [
    'Explain that more simply.', 'Show me a practical example.', 'Ask me a practice question.'
  ];
}
