import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import {
  canChangeMode, canSelectDocument, canSendQuestion, conversationMode, filterConversations,
  followUpSuggestions, learningSuggestions, shouldSendOnEnter, toggleDocumentSelection, tutorActivities,
} from '../src/components/tutor/workspace.ts';

const document = (id, status = 'ready') => ({ id, filename: `${id}.txt`, file_type: 'txt', file_size: 100, chunk_count: 1, status, created_at: '2026-01-01T00:00:00Z' });
const conversation = (id, title, document_ids = []) => ({ id, title, document_ids, created_at: '', updated_at: '' });
const general = conversation('a', 'Linear Algebra');
const grounded = conversation('b', 'Physics Notes', ['doc']);
let server;
let welcome;
let chat;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom' });
  welcome = await server.ssrLoadModule('/src/components/tutor/TutorWelcome.tsx');
  chat = await server.ssrLoadModule('/src/components/tutor/TutorChat.tsx');
});
after(async () => { await server?.close(); });

function elements(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(child => elements(child, predicate));
  if (!node || typeof node !== 'object' || !node.props) return [];
  return [...(predicate(node) ? [node] : []), ...elements(node.props.children, predicate)];
}

test('mode-specific activity selections populate only the supplied prompt callback', () => {
  assert.deepEqual(learningSuggestions('Vectors', ['vectors', 'Topology'], ['Linear Algebra', 'Topology']), ['Vectors', 'Linear Algebra', 'Topology']);
  assert.equal(tutorActivities('general', 'Vectors').length, 4);
  assert.equal(tutorActivities('documents').length, 4);
  assert.match(tutorActivities('general', 'Vectors')[0].prompt, /Vectors/);
  assert.match(tutorActivities('documents')[0].prompt, /selected study materials/);
  assert.match(followUpSuggestions('documents').join(' '), /material/);
  const picked = [];
  for (const mode of ['general', 'documents']) {
    const tree = welcome.TutorWelcome({ name: 'Avery Rivera', mode, topics: ['Vectors'], selectedCount: 1, disabled: false, onPrompt: prompt => picked.push(prompt), onMaterials() {} });
    const buttons = elements(tree, item => item.type === 'button' && item.props.className === 'tutor-activity');
    assert.equal(buttons.length, 4);
    assert.equal(buttons[0].props.type, 'button');
    buttons[0].props.onClick();
    assert.equal(picked.at(-1), tutorActivities(mode, 'Vectors')[0].prompt);
    assert.match(renderToStaticMarkup(tree), /Avery Rivera/);
  }
  assert.equal(picked.length, 2);
});

test('conversation search is case-insensitive and preserves server order and mode', () => {
  const records = [grounded, general];
  assert.deepEqual(filterConversations(records, '  ALGEBRA '), [general]);
  assert.deepEqual(filterConversations(records, ' '), records);
  assert.deepEqual(filterConversations(records, 'missing'), []);
  assert.equal(conversationMode(general), 'general');
  assert.equal(conversationMode(grounded), 'documents');
});

test('mode changes lock for saved conversations and busy actions', () => {
  assert.equal(canChangeMode(null, false), true);
  assert.equal(canChangeMode('saved', false), false);
  assert.equal(canChangeMode(null, true), false);
  const selections = [];
  const tree = chat.TutorModeSelector({ mode: 'general', locked: false, activeConversation: null, onMode: value => selections.push(value) });
  const radios = elements(tree, item => item.type === 'input');
  assert.deepEqual(radios.map(item => item.props.checked), [true, false]);
  radios[1].props.onChange();
  assert.deepEqual(selections, ['documents']);
  const locked = chat.TutorModeSelector({ mode: 'documents', locked: true, activeConversation: 'saved', onMode() {} });
  assert.equal(elements(locked, item => item.type === 'fieldset')[0].props.disabled, true);
});

test('document selection requires ready documents, grounded mode, and an unlocked conversation', () => {
  const ready = document('ready');
  const failed = document('failed', 'failed');
  assert.deepEqual(toggleDocumentSelection(ready, [], 'general', null, false), []);
  assert.deepEqual(toggleDocumentSelection(failed, [], 'documents', null, false), []);
  assert.deepEqual(toggleDocumentSelection(ready, [], 'documents', 'saved', false), []);
  assert.deepEqual(toggleDocumentSelection(ready, [], 'documents', null, true), []);
  assert.deepEqual(toggleDocumentSelection(ready, [], 'documents', null, false), ['ready']);
  assert.deepEqual(toggleDocumentSelection(ready, ['ready'], 'documents', null, false), []);
  const full = ['ready', 'two', 'three', 'four', 'five'];
  assert.equal(canSelectDocument(document('six'), full, 'documents', null, false), false);
  assert.equal(canSelectDocument(ready, full, 'documents', null, false), true);
  assert.deepEqual(toggleDocumentSelection(ready, full, 'documents', null, false), full.slice(1));
});

test('composer blocks empty and ungrounded sends and respects multiline and IME keystrokes', () => {
  assert.equal(canSendQuestion('  ', 'general', [], false), false);
  assert.equal(canSendQuestion('Question', 'documents', [], false), false);
  assert.equal(canSendQuestion('Question', 'documents', ['doc'], false), true);
  assert.equal(canSendQuestion('Question', 'general', [], true), false);
  assert.equal(canSendQuestion('a'.repeat(2001), 'general', [], false), false);
  const event = { key: 'Enter', shiftKey: false, isComposing: false, keyCode: 13 };
  assert.equal(shouldSendOnEnter(event), true);
  assert.equal(shouldSendOnEnter({ ...event, shiftKey: true }), false);
  assert.equal(shouldSendOnEnter({ ...event, isComposing: true }), false);
  assert.equal(shouldSendOnEnter({ ...event, keyCode: 229 }), false);
  let submitted = 0;
  const tree = chat.TutorComposer({ question: 'Explain this', mode: 'documents', documents: [document('doc')], selectedDocs: [], busy: false, composerRef: null, onChange() {}, onSend: () => submitted++, onMaterials() {} });
  const form = elements(tree, item => item.type === 'form')[0];
  form.props.onSubmit({ preventDefault() {} });
  assert.equal(submitted, 0);
  assert.match(renderToStaticMarkup(tree), /aria-label="Send question" disabled/);
  const readyTree = chat.TutorComposer({ question: 'Explain this', mode: 'documents', documents: [document('doc')], selectedDocs: ['doc'], busy: false, composerRef: null, onChange() {}, onSend: () => submitted++, onMaterials() {} });
  elements(readyTree, item => item.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  assert.equal(submitted, 1);
  const textarea = elements(readyTree, item => item.type === 'textarea')[0];
  let keyboardSubmissions = 0;
  const keyEvent = { key: 'Enter', shiftKey: false, nativeEvent: { isComposing: false, keyCode: 13 }, preventDefault() {}, currentTarget: { form: { requestSubmit: () => keyboardSubmissions++ } } };
  textarea.props.onKeyDown(keyEvent);
  textarea.props.onKeyDown({ ...keyEvent, shiftKey: true });
  textarea.props.onKeyDown({ ...keyEvent, nativeEvent: { isComposing: true, keyCode: 229 } });
  assert.equal(keyboardSubmissions, 1);
});

test('assistant renders supplied citations and code controls, and general answers contain no sources', () => {
  const message = { id: 'm', conversation_id: 'c', role: 'assistant', content: '## Example\n\n```js\nconst a = 1;\n```', sources: [], created_at: '' };
  const generalMarkup = renderToStaticMarkup(h(chat.TutorMessageView, { message, studentName: 'Avery Rivera' }));
  assert.match(generalMarkup, /Copy response/);
  assert.match(generalMarkup, /Copy code/);
  assert.doesNotMatch(generalMarkup, /Retrieved Sources/);
  const groundedMarkup = renderToStaticMarkup(h(chat.TutorMessageView, { message: { ...message, sources: [{ reference: 1, source: 'notes.pdf', page: 2, chunk_index: 0 }] }, studentName: 'Avery Rivera' }));
  assert.match(groundedMarkup, /Retrieved Sources/);
  assert.match(groundedMarkup, /notes\.pdf/);
  assert.match(groundedMarkup, /Page 2/);
  assert.match(groundedMarkup, /Chunk 0/);
});
