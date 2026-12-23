import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCourseApi } from '../src/services/courseApi.ts';
import { createCourseAttempt } from '../src/services/courseCreation.ts';
import { learningTopicLink, queryTopicReference, roadmapTopicLink, topicModuleLink } from '../src/components/learning/topicLinks.ts';

const course = '4b232b5e-c0ed-434a-bff0-ff6f49bb57a5';
const topic = 'values';
const base = `/api/v1/courses/${course}/topics/${topic}`;

test('scoped educational calls require explicit writes and pass settings and retry keys', async () => {
  const calls = [];
  const api = createCourseApi({ request: async (...args) => calls.push(args) });
  const signal = new AbortController().signal;
  await api.topicLearning(course, topic, signal);
  await api.lesson(course, topic, signal);
  await api.topicAssessment(course, topic, { confirmed: true, difficulty: 'easy', question_count: 10 }, 'a', signal);
  await api.topicChallenge(course, topic, { duration_days: 7, questions_per_day: 3, difficulty: 'medium' }, 'p', signal);
  await api.topicTutor(course, topic, ['doc'], signal);
  await api.dashboardLearning(signal);
  assert.deepEqual(calls.map(([path, init]) => [
    path, init.method ?? 'GET', init.body ? JSON.parse(init.body) : null, init.headers?.['Idempotency-Key'] ?? null, init.signal,
  ]), [
    [base + '/learning', 'GET', null, null, signal],
    [base + '/lesson', 'POST', null, null, signal],
    [base + '/assessments', 'POST', { confirmed: true, difficulty: 'easy', question_count: 10 }, 'a', signal],
    [base + '/daily-practice', 'POST', { duration_days: 7, questions_per_day: 3, difficulty: 'medium' }, 'p', signal],
    [base + '/tutor', 'POST', { document_ids: ['doc'] }, null, signal],
    ['/api/v1/dashboard/learning', 'GET', null, null, signal],
  ]);
});

test('module links round-trip a topic reference and reject invalid routes', () => {
  const reference = { courseId: course, topicId: topic };
  const link = new URL(topicModuleLink('/quiz', reference, { assessment: 'saved-assessment' }), 'https://example.edu');
  assert.deepEqual(queryTopicReference(link.searchParams), reference);
  assert.equal(roadmapTopicLink(reference), `/learning/courses/${course}?topic=values`);
  assert.equal(learningTopicLink(reference, 'practice'), `/learning/courses/${course}/topics/values?action=practice`);
  assert.equal(queryTopicReference(new URLSearchParams({ course, topicId: '../other' })), null);
  assert.equal(queryTopicReference(new URLSearchParams({ course: '//evil.example', topicId: topic })), null);
});

test('topic operation retry keys are reused only within the selected operation and account', async () => {
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
  const payload = { difficulty: 'medium' };
  const first = await createCourseAttempt('student', storage, `assessment:${course}:values`).keyFor(payload);
  assert.equal(await createCourseAttempt('student', storage, `assessment:${course}:values`).keyFor(payload), first);
  assert.notEqual(await createCourseAttempt('other', storage, `assessment:${course}:values`).keyFor(payload), first);
  assert.notEqual(await createCourseAttempt('student', storage, `assessment:${course}:loops`).keyFor(payload), first);
  assert.notEqual(await createCourseAttempt('student', storage, `practice:${course}:values`).keyFor(payload), first);
});
import { lessonSections, adjacentTopics, readingSection } from '../src/components/learning/lessonReading.ts';

const lesson = { learning_objectives: ['Learn arrays'], explanation: ['Saved explanation'], practical_examples: [], code_examples: [], important_concepts: ['Indexing'], common_mistakes: [], summary: 'Summary text', revision_points: ['Review indexes'] };

test('lesson navigation uses only actual populated saved sections', () => {
  assert.deepEqual(lessonSections(lesson).map(item => item.id), ['learning-objectives','concept-explanation','important-concepts','summary','revision-points']);
  assert.ok(lessonSections({...lesson, code_examples:[{code:'print(1)'}]}).some(item => item.id === 'code-examples'));
});

test('topic navigation uses saved order and excludes structural nodes', () => {
  const roadmap = {nodes:[{id:'c',kind:'topic',order:4},{id:'root',kind:'stage',order:0},{id:'a',kind:'topic',order:1},{id:'b',kind:'topic',order:3}]};
  assert.deepEqual(adjacentTopics(roadmap,'b'),{previous:roadmap.nodes[2],next:roadmap.nodes[0]});
  assert.equal(adjacentTopics(roadmap,'a').previous,undefined);
  assert.deepEqual(adjacentTopics(roadmap,'root'),{});
});

test('reading position follows the visible section without modifying saved data', () => {
  const positions = [{id:'a',top:-20},{id:'b',top:70},{id:'c',top:800}];
  assert.equal(readingSection(positions,100),'b');
  assert.equal(readingSection(positions,-100),'a');
  assert.equal(readingSection([],100),undefined);
});
