import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { allMasteryTargets, remainingMasteryTargets, completedTopics, continueCourse, continueLink, filterLibrary, libraryCounts, libraryCourseView, masteryKey, masteryTargets, newCourseLink, normalizeSubject, previewTopics, resolvedProgress, subjectSuggestions, subjectTheme } from '../src/components/learning/library.ts';

const prefs = { title: 'Learning', subject: 'Python', current_knowledge_level: 'Beginner', target_knowledge_level: 'Intermediate', learning_objective: 'Learn to code', duration_days: null, daily_study_minutes: null };
const makeCourse = (id, title, subject, status = 'active', updated_at = '2026-12-01T00:00:00Z') => ({ ...prefs, id, title, subject, status, created_at: updated_at, updated_at });
const node = (id, title, order, status, required = true, prerequisite_ids = []) => ({ id, title, order, status, required, prerequisite_ids, kind: 'topic', description: '', parent_id: null, learning_objectives: [], is_entry: false, progress_updated_at: null });
const graph = (course_id, nodes) => ({ course_id, nodes, edges: [], entry_topic_ids: [] });
const active = { course: makeCourse('a', 'Python projects', 'Programming'), progress: { course_id: 'a', required_topics: 3, completed_required_topics: 1, percentage: 33.33 }, roadmap: graph('a', [node('one', 'Values', 0, 'completed'), node('two', 'Loops', 1, 'in_progress', true, ['one']), node('three', 'Files', 2, 'not_started', true, ['two']), node('optional', 'Extras', 3, 'completed', false)]) };
const completed = { course: makeCourse('b', 'Algebra basics', 'Mathematics'), progress: { course_id: 'b', required_topics: 1, completed_required_topics: 1, percentage: 100 }, roadmap: graph('b', [node('one', 'Equations', 0, 'completed')]) };
const archived = { course: makeCourse('c', 'Database models', 'SQL', 'archived', '2026-12-05T00:00:00Z'), progress: { course_id: 'c', required_topics: 1, completed_required_topics: 0, percentage: 0 }, roadmap: graph('c', [node('one', 'Tables', 0, 'not_started')]) };
const rows = [active, completed, archived];
let server, ui, form, setup;

before(async () => {
  server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  ui = await server.ssrLoadModule('/src/components/learning/CourseLibrary.tsx');
  form = await server.ssrLoadModule('/src/components/learning/CourseForm.tsx');
  setup = await server.ssrLoadModule('/src/components/learning/CourseSetupFields.tsx');
});
after(async () => { await server?.close(); });
const render = (Component, props) => renderToStaticMarkup(h(MemoryRouter, null, h(Component, props)));

test('library filters actual lifecycle and completion, and handles zero, one and multiple courses', () => {
  assert.deepEqual(libraryCounts([]), { All: 0, Active: 0, Completed: 0, Archived: 0 });
  assert.deepEqual(libraryCounts([active]), { All: 1, Active: 1, Completed: 0, Archived: 0 });
  assert.deepEqual(libraryCounts(rows), { All: 3, Active: 1, Completed: 1, Archived: 1 });
  assert.deepEqual(filterLibrary(rows, 'Completed', '', 'title', null), [completed]);
  assert.deepEqual(filterLibrary(rows, 'Archived', '', 'recent', null), [archived]);
  assert.deepEqual(filterLibrary(rows, 'Active', ' programming ', 'recent', null), [active]);
  assert.deepEqual(filterLibrary(rows, 'All', 'ALGEBRA', 'title', null), [completed]);
  assert.deepEqual(filterLibrary(rows, 'Active', 'SQL', 'title', null), []);
  assert.equal(libraryCourseView({ ...completed, course: { ...completed.course, status: 'archived' } }), 'Archived');
});

test('sort uses real course titles, progress and available activity without mutating source records', () => {
  const learning = { recent_activity: [{ course_id: 'a', occurred_at: '2026-12-07T00:00:00Z' }] };
  assert.deepEqual(filterLibrary(rows, 'All', '', 'title', null).map(row => row.course.id), ['b','c','a']);
  assert.deepEqual(filterLibrary(rows, 'All', '', 'progress', null).map(row => row.course.id), ['b','a','c']);
  assert.deepEqual(filterLibrary(rows, 'All', '', 'recent', learning).map(row => row.course.id), ['a','c','b']);
  assert.deepEqual(rows.map(row => row.course.id), ['a','b','c']);
});

test('progress fallback, completed topic totals and next topic respect real saved graph data', () => {
  assert.equal(resolvedProgress(active), active.progress);
  assert.deepEqual(resolvedProgress({ ...active, progress: null }), active.progress);
  assert.equal(resolvedProgress({ ...active, progress: null, roadmap: null }), null);
  assert.equal(completedTopics(rows, null), 3);
  assert.equal(completedTopics([{ ...active, roadmap: null }], null), null);
  assert.equal(completedTopics([], null), 0);
  assert.equal(completedTopics(rows, { completed_topics: 9 }), 9);
  assert.equal(continueCourse(rows, null), active);
  assert.equal(continueCourse([archived, completed], null), undefined);
  assert.equal(continueLink(active), '/learning/courses/a?continue=1');
  assert.equal(continueLink(completed), '/learning/courses/b');
  assert.ok(previewTopics(active).some(topic => topic.id === 'two'));
  assert.equal(masteryTargets(rows, null).length, 6);
  assert.equal(masteryTargets(Array.from({ length: 10 }, (_, index) => ({ ...active, course: { ...active.course, id: String(index) } })), null).length, 12);
});

test('mastery coverage checks all small libraries and only missing evidence for a full check', () => {
  const targets = allMasteryTargets(rows);
  assert.equal(targets.length, 6);
  const mastery = { [masteryKey('a', 'one')]: 'mastered', [masteryKey('b', 'one')]: 'insufficient_evidence' };
  assert.equal(remainingMasteryTargets(rows, mastery).length, 4);
  const everyTopic = Object.fromEntries(targets.map(({ courseId, topic }) => [masteryKey(courseId, topic.id), 'mastered']));
  assert.equal(remainingMasteryTargets(rows, everyTopic).length, 0);
  const full = render(ui.LibraryOverview, { data: { rows, learning: null }, mastery: everyTopic, masteryTotal: targets.length, masteryLoading: false, onCheckRemaining() {} });
  assert.match(full, /All saved topics checked/);
  assert.match(full, /Mastered topics<\/p><p[^>]*>6<\/p>/);
  assert.doesNotMatch(full, /Check all available topics/);
  const incomplete = render(ui.LibraryOverview, { data: { rows: rows.map(row => row === archived ? { ...row, roadmap: null } : row), learning: null }, mastery: Object.fromEntries(targets.slice(0, 5).map(({ courseId, topic }) => [masteryKey(courseId, topic.id), 'mastered'])), masteryTotal: 5, masteryLoading: false });
  assert.match(incomplete, /5\/5 available topics checked/);
  assert.doesNotMatch(incomplete, /All saved topics checked/);
});

test('subject suggestions are curated or personalized using actual profile preferences, and links only prefill', () => {
  const suggestions = subjectSuggestions({ interests: ['Data science', 'data science', 'Botany'], learning_goals: 'Improve SQL database queries.' });
  assert.equal(suggestions.filter(item => item.subject.toLowerCase() === 'data science').length, 1);
  assert.equal(suggestions.find(item => item.subject === 'Botany').personalized, true);
  assert.equal(suggestions.find(item => item.subject === 'SQL and databases').personalized, true);
  const themes = new Set(subjectSuggestions({ interests: null, learning_goals: null }).map(item => item.theme));
  for (const theme of ['programming','data','math','psychology','web','database']) assert.ok(themes.has(theme));
  assert.equal(subjectTheme('Linear algebra'), 'math');
  assert.equal(normalizeSubject('  SQL  '), 'SQL');
  assert.equal(normalizeSubject('a'.repeat(161)), '');
  assert.equal(new URL(newCourseLink('C++ & data'), 'https://example.test').searchParams.get('subject'), 'C++ & data');
  assert.match(render(ui.ExploreSubjects, { suggestions }), /href="\/learning\/new\?subject=Data\+science"/);
});

test('course cards and overview present genuine progress, mastery evidence and archived controls', () => {
  const mastery = { [masteryKey('a', 'one')]: 'mastered', [masteryKey('a', 'two')]: 'developing' };
  const activeMarkup = render(ui.LibraryCourseCard, { row: active, mastery, busy: false, onEdit() {}, onStatus() {} });
  assert.match(activeMarkup, /1 of 3 required topics/);
  assert.match(activeMarkup, /33\.33%/);
  assert.match(activeMarkup, /Mastered/);
  assert.match(activeMarkup, /Developing mastery/);
  assert.match(activeMarkup, /Continue learning/);
  const completedMarkup = render(ui.LibraryCourseCard, { row: completed, mastery: {}, busy: false, onEdit() {}, onStatus() {} });
  assert.match(completedMarkup, /data-status="Completed"/);
  assert.match(completedMarkup, /100%/);
  const archivedMarkup = render(ui.LibraryCourseCard, { row: archived, mastery: {}, busy: false, onEdit() {}, onStatus() {} });
  assert.match(archivedMarkup, /Resume course/);
  assert.doesNotMatch(archivedMarkup, /Continue learning/);
  assert.match(render(ui.ContinueLearning, { row: active, mastery }), /Next topic.*Loops/);
  const overview = render(ui.LibraryOverview, { data: { rows, learning: null }, mastery, masteryTotal: 6, masteryLoading: false, onCheckRemaining() {} });
  assert.match(overview, /Active courses<\/p><p[^>]*>1<\/p>/);
  assert.match(overview, /Completed courses<\/p><p[^>]*>1<\/p>/);
  assert.match(overview, /Completed topics<\/p><p[^>]*>3<\/p>/);
  assert.match(overview, /Mastered topics<\/p><p[^>]*>1<\/p>/);
  assert.match(overview, /2\/6 saved topics checked/);
  const empty = render(ui.LibraryOverview, { data: { rows: [], learning: null }, mastery: {}, masteryLoading: false, masteryTotal: 0 });
  assert.match(empty, /No courses yet/);
  assert.match(render(ui.LibraryEmpty, { title: 'Start your first course', children: 'Choose a subject' }), /Start your first course/);
});

test('new course setup prefills subject while retaining the seven original fields and explicit submission', () => {
  const options = { subject: 'Data science', suggestions: subjectSuggestions({ interests: null, learning_goals: null }), profileGoal: 'Understand statistics' };
  const html = render(form.CourseForm, { renderSetup: id => h(setup.CourseSetupFields, { id, setup: options, busy: false, submitLabel: 'Generate roadmap' }), busy: false, submitLabel: 'Generate roadmap', onSubmit() {} });
  assert.match(html, /name="subject"[^>]*value="Data science"/);
  for (const field of ['title','subject','current_knowledge_level','target_knowledge_level','learning_objective','duration_days','daily_study_minutes']) assert.ok(html.includes(`name="${field}"`));
  assert.match(html, /Your course setup/);
  assert.match(html, /Use my profile learning goal/);
  assert.equal((html.match(/type="submit"/g) ?? []).length, 1);
  const pending = render(setup.CourseSetupFields, { id: 'setup', setup: options, busy: true, submitLabel: 'Generating roadmap' });
  assert.match(pending, /Preparing your learning roadmap/);
  assert.match(pending, /type="submit" disabled/);
  const edit = render(form.CourseForm, { initial: prefs, busy: false, submitLabel: 'Save preferences', onSubmit() {} });
  assert.match(edit, /Save preferences/);
  assert.doesNotMatch(edit, /Your course setup/);
});
