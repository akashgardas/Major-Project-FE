import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const student = {
  id: 'student-one', name: 'First Student', email: 'first@example.edu', created_at: null,
  educational_level: null, interests: null, learning_goals: null, preferred_difficulty: null, daily_learning_target: null,
};
const other = { ...student, id: 'student-two', name: 'Second Student', email: 'second@example.edu' };
const empty = {
  completed_assessments: 0, average_assessment_percentage: null, completed_daily_quizzes: 0,
  current_daily_quiz_streak: 0, longest_daily_quiz_streak: 0, daily_quiz_accuracy: null,
  active_challenge: null, today_daily_quiz: null, uploaded_documents: 0, tutor_conversations: 0,
};
const saved = {
  ...empty, completed_assessments: 2, average_assessment_percentage: 74.5,
  completed_daily_quizzes: 3, current_daily_quiz_streak: 2, longest_daily_quiz_streak: 3,
  daily_quiz_accuracy: 80, uploaded_documents: 1, tutor_conversations: 1,
  active_challenge: {
    id: 'challenge-1', topic: 'Cell biology', difficulty: 'medium', timezone: 'Asia/Kolkata',
    questions_per_day: 5, duration_days: 7, status: 'active', starts_on: '2030-01-01', ends_on: '2030-01-07',
    closed_on: null, completed_days: 3, remaining_days: 4, progress_percent: 42.86, accuracy: 80,
    current_streak: 2, longest_streak: 3,
  },
  today_daily_quiz: { challenge_id: 'challenge-1', quiz_id: 'quiz-today', completed: false, quiz_date: '2030-01-04' },
};
const instant = '2030-01-04T10:00:00Z';
const records = [
  { type: 'assessment_completed', id: 'assessment/1', title: 'Biology assessment', challenge_id: null },
  { type: 'daily_quiz_completed', id: 'quiz-1', title: 'Cell biology', challenge_id: 'challenge-1' },
  { type: 'document_uploaded', id: 'document-1', title: 'Cell notes.pdf', challenge_id: null },
  { type: 'tutor_conversation', id: 'conversation-1', title: 'Understanding cell membranes', challenge_id: null },
].map(item => ({ ...item, occurred_at: instant }));
const performance = {
  assessments: [{
    id: 'assessment/1', topic: 'Biology assessment', difficulty: 'medium', correct_count: 3,
    question_count: 5, accuracy: 60, submitted_at: instant,
  }],
  weak_subtopics: [{ subtopic: 'Cell membranes', correct_count: 0, question_count: 2, accuracy: 0 }],
};

let server;
let api, dashboardApi, Dashboard, AuthContext, sections, courseApi, courseLoader, courseSection, dashboardData, actions;

before(async () => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } });
  server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  ({ api, coursesApi: courseApi } = await server.ssrLoadModule('/src/services/api.ts'));
  ({ dashboardApi } = await server.ssrLoadModule('/src/services/dashboardApi.ts'));
  ({ Dashboard } = await server.ssrLoadModule('/src/pages/Dashboard.tsx'));
  ({ AuthContext } = await server.ssrLoadModule('/src/contexts/authContext.ts'));
  sections = await server.ssrLoadModule('/src/components/dashboard/DashboardSections.tsx');
  actions = await server.ssrLoadModule('/src/components/dashboard/DashboardActions.tsx');
  dashboardData = await server.ssrLoadModule('/src/components/dashboard/dashboardData.ts');
  courseLoader = await server.ssrLoadModule('/src/components/dashboard/dashboardCoursesData.ts');
  courseSection = await server.ssrLoadModule('/src/components/dashboard/DashboardCourses.tsx');
});

after(async () => { await server?.close(); });

function render(Component, props, profile = student) {
  return renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/dashboard'] },
    h(AuthContext.Provider, { value: { status: 'authenticated', student: profile } }, h(Component, props))));
}

test('loads all dashboard endpoints through the authenticated client with bounded limits', async t => {
  const calls = [];
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', (url, options) => {
    const { pathname, search } = new URL(url);
    if (pathname === '/api/v1/auth/login') return Response.json({ student, access_token: 'fixture-one' });
    if (pathname === '/api/v1/students/me') return Response.json(student);
    assert.equal(options.headers.get('Authorization'), 'Bearer fixture-one');
    assert.equal(options.credentials, 'include');
    assert.equal(options.signal, controller.signal);
    assert.equal(options.method ?? 'GET', 'GET');
    calls.push(pathname + search);
    return Response.json({
      '/api/v1/dashboard/summary': saved,
      '/api/v1/dashboard/activity?limit=8': records,
      '/api/v1/dashboard/performance?limit=10': performance,
    }[pathname + search]);
  });
  await api.login(student.email, 'fixture-password');
  assert.deepEqual(await Promise.all([
    dashboardApi.summary(controller.signal),
    dashboardApi.activity(controller.signal),
    dashboardApi.performance(controller.signal),
  ]), [saved, records, performance]);
  assert.deepEqual(calls, [
    '/api/v1/dashboard/summary', '/api/v1/dashboard/activity?limit=8', '/api/v1/dashboard/performance?limit=10',
  ]);
});

test('shows empty states and zero counts, and distinguishes unavailable scores from zero percent', () => {
  assert.match(render(sections.LearningStatistics, { summary: empty }), /Completed assessments<\/dt><dd[^>]*>0<\/dd>/);
  assert.match(render(sections.LearningStatistics, { summary: empty }), /Not yet assessed/);
  assert.match(render(sections.LearningStatistics, { summary: { ...empty, average_assessment_percentage: 0 } }), />0%</);
  const challenge = render(sections.ActiveChallenge, { summary: empty });
  assert.match(challenge, /href="\/daily-quizzes\?new=1"[^>]*>Create a challenge/);
  const scores = render(sections.AssessmentAnalytics, { performance: { assessments: [], weak_subtopics: [] } });
  assert.match(scores, /Complete an assessment/);
  assert.doesNotMatch(scores, /width:|Revision priorities/);
  assert.match(render(sections.RecentActivity, { items: [] }), /will appear here/);
});

test('renders actual scores, challenge progress, revision priorities and activity destinations', () => {
  const challenge = render(sections.ActiveChallenge, { summary: saved });
  assert.match(challenge, /Cell biology/);
  assert.match(challenge, /Day 4 of 7 · 4 days remaining/);
  assert.match(challenge, /3 of 7 daily quizzes completed/);
  assert.match(challenge, /aria-valuenow="42.86"/);
  assert.match(challenge, /challenge=challenge-1&amp;today=1"[^>]*>Continue today/);
  assert.match(render(sections.DailyQuizPerformance, { summary: saved }), />80%</);
  const completedToday = { ...saved, today_daily_quiz: { ...saved.today_daily_quiz, completed: true } };
  assert.match(render(sections.ActiveChallenge, { summary: completedToday }), /challenge=challenge-1&amp;quiz=quiz-today"[^>]*>Review today/);
  const scores = render(sections.AssessmentAnalytics, { performance });
  const revision = render(sections.RevisionPriorities, { performance });
  assert.match(scores, /href="\/quiz\?assessment=assessment%2F1"/);
  assert.match(scores, /width:60%/);
  assert.match(revision, /0\/2 correct \u00b7 0%/);
  assert.match(revision, /href="\/quiz\?topic=Cell\+membranes"/);
  const activity = render(sections.RecentActivity, { items: records });
  for (const target of [
    '/quiz?assessment=assessment%2F1', '/daily-quizzes?challenge=challenge-1&amp;quiz=quiz-1', '/tutor', '/tutor?conversation=conversation-1',
  ]) assert.ok(activity.includes(`href="${target}"`), target);
  assert.match(activity, /datetime="2030-01-04T10:00:00Z"/i);
  assert.match(activity, /Cell notes\.pdf/);
  assert.match(activity, /Understanding cell membranes/);
});

test('renders current student identity, loading and retry states, and all quick actions', () => {
  const dashboard = render(Dashboard, {}, other);
  assert.match(dashboard, /Good (morning|afternoon|evening), Second/);
  assert.doesNotMatch(dashboard, /second@example.edu|Second Student/);
  assert.doesNotMatch(dashboard, /First Student|Cell biology/);
  for (const target of ['/tutor', '/quiz', '/daily-quizzes', '/learning', '/learning/planner']) assert.ok(dashboard.includes(`href="${target}"`));
  assert.doesNotMatch(dashboard, /href="\/profile"/);
  assert.match(dashboard, /Loading learning statistics/);
  const error = render(sections.DashboardPending, { label: 'recent activity', error: true, retry: () => {} });
  assert.match(error, /role="alert"/);
  assert.match(error, /aria-label="Retry loading recent activity"/);
});

test('rejects a late dashboard response from the previous account and signs out on expired refresh', async t => {
  const pending = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', (url, options) => {
    const { pathname } = new URL(url);
    const bearer = options.headers.get('Authorization');
    if (pathname.endsWith('/auth/login')) {
      const profile = JSON.parse(options.body).email === student.email ? student : other;
      return Response.json({ student: profile, access_token: profile.id });
    }
    if (pathname.endsWith('/students/me')) return Response.json(bearer === `Bearer ${student.id}` ? student : other);
    if (pathname.endsWith('/dashboard/summary')) {
      return bearer === `Bearer ${student.id}` ? pending.promise : Response.json(empty);
    }
    return Response.json({}, { status: 401 });
  });
  await api.login(student.email, 'fixture-password');
  const request = dashboardApi.summary(new AbortController().signal);
  await api.login(other.email, 'fixture-password');
  pending.resolve(Response.json(saved));
  await assert.rejects(request, { name: 'AbortError' });
  assert.deepEqual(await dashboardApi.summary(new AbortController().signal), empty);
  await assert.rejects(dashboardApi.activity(new AbortController().signal), { status: 401 });
  assert.equal(api.getSession().status, 'anonymous');
});

const courseProgress = { course_id: 'course-1', title: 'Cell Biology', completed_required_topics: 1, required_topics: 3, percentage: 33.33 };
const topic = { id: 'membranes', title: 'Cell membranes', kind: 'topic', required: true, status: 'in_progress', prerequisite_ids: [], order: 1 };
const learning = { active_course_count: 1, completed_topics: 1, courses: [courseProgress], recent_activity: [{ course_id: 'course-1', course_title: 'Cell Biology', topic_id: 'membranes', topic_title: 'Cell membranes', kind: 'lesson_generated', occurred_at: instant }] };
const courseData = { learning, previews: [{ ...courseProgress, subject: 'Biology', nextTopic: 'Cell membranes', completed: false }], additional: [], completedPreviewUnavailable: false };
const emptyLearning = { active_course_count: 0, completed_topics: 0, courses: [], recent_activity: [] };
const emptyCourses = { learning: emptyLearning, previews: [], additional: [], completedPreviewUnavailable: false };

test('welcome and today actions use real student state, time and available routes', () => {
  assert.equal(dashboardData.greeting('  Avery Rivera ', new Date(2030, 0, 4, 9)), 'Good morning, Avery');
  assert.equal(dashboardData.greeting('Avery Rivera', new Date(2030, 0, 4, 14)), 'Good afternoon, Avery');
  assert.equal(dashboardData.greeting('Avery Rivera', new Date(2030, 0, 4, 21)), 'Good evening, Avery');
  const fresh = dashboardData.learningActions(empty, emptyCourses, { assessments: [], weak_subtopics: [] }, []);
  assert.deepEqual(fresh, []);
  assert.equal(dashboardData.welcomeAction(fresh, empty, emptyCourses).to, '/learning/new');
  const welcome = render(actions.DashboardWelcome, { name: 'Avery Rivera', recommendation: dashboardData.welcomeAction(fresh, empty, emptyCourses), now: new Date(2030, 0, 4, 10) });
  assert.match(welcome, /Good morning, Avery/);
  assert.doesNotMatch(welcome, /Avery Rivera|example.edu/);
  const workflows = [{ id: 'workflow-1', topic: 'Cell revision', status: 'awaiting_approval' }, { id: 'done', topic: 'Completed workflow', status: 'completed' }];
  const today = dashboardData.learningActions(saved, courseData, performance, workflows);
  assert.equal(today.length, 5);
  assert.equal(dashboardData.welcomeAction(today, saved, courseData).to, '/daily-quizzes?challenge=challenge-1&today=1');
  assert.ok(today.some(item => item.to === '/learning/courses/course-1?continue=1' && item.description.includes('Cell membranes')));
  assert.ok(today.some(item => item.to === '/learning/courses/course-1/topics/membranes'));
  assert.ok(today.some(item => item.to === '/quiz?topic=Cell+membranes'));
  assert.ok(today.some(item => item.to === '/learning?workflow=workflow-1'));
  assert.ok(!today.some(item => item.to.includes('done')));
  assert.match(render(actions.TodayLearning, { actions: today }), /Resumable learning plans/);
  assert.match(render(actions.TodayLearning, { actions: [], unavailable: true }), /Some learning activity is unavailable/);
  assert.doesNotMatch(render(actions.TodayLearning, { actions: [], unavailable: true }), /Choose your next step/);
});

test('daily quiz actions respect supplied status and mismatched challenge identifiers', () => {
  assert.equal(dashboardData.todayQuizAction(empty), null);
  assert.equal(dashboardData.todayQuizAction({ ...saved, today_daily_quiz: { ...saved.today_daily_quiz, quiz_id: null } }).title, 'Start today\u2019s quiz');
  assert.equal(dashboardData.todayQuizAction({ ...saved, today_daily_quiz: { ...saved.today_daily_quiz, challenge_id: 'other' } }), null);
  const completed = { ...saved, today_daily_quiz: { ...saved.today_daily_quiz, challenge_id: 'other', completed: true } };
  assert.match(render(sections.ActiveChallenge, { summary: completed }), /challenge=challenge-1"[^>]*>Open challenge/);
  assert.equal(dashboardData.todayQuizAction(completed).to, '/daily-quizzes?challenge=other&quiz=quiz-today');
  assert.match(render(sections.DailyQuizPerformance, { summary: empty }), /0 days/);
  assert.match(render(sections.DailyQuizPerformance, { summary: empty }), /Not yet assessed/);
});

test('course previews use bounded detail requests, completed courses and new-student empty states', async t => {
  let calls = [];
  const signal = new AbortController().signal;
  t.mock.method(courseApi, 'dashboardLearning', async () => { calls.push('learning'); return learning; });
  t.mock.method(courseApi, 'get', async id => { calls.push(`get:${id}`); return { subject: 'Biology' }; });
  t.mock.method(courseApi, 'roadmap', async id => { calls.push(`roadmap:${id}`); return { nodes: [topic] }; });
  let data = await courseLoader.loadDashboardCourses(signal);
  assert.equal(data.previews[0].nextTopic, 'Cell membranes');
  assert.equal(data.previews[0].subject, 'Biology');
  assert.deepEqual(calls, ['learning', 'get:course-1', 'roadmap:course-1']);
  let html = render(courseSection.DashboardCourses, { data, error: false, retry() {} });
  assert.match(html, /Next topic.*Cell membranes/);
  assert.match(html, /1 of 3 required topics/);
  assert.match(html, /View roadmap/);
  const many = Array.from({ length: 8 }, (_, index) => ({ ...courseProgress, course_id: 'course-' + index }));
  courseApi.dashboardLearning.mock.mockImplementation(async () => ({ ...learning, active_course_count: 8, courses: many }));
  calls = [];
  data = await courseLoader.loadDashboardCourses(signal);
  assert.equal(data.previews.length, 2);
  assert.equal(data.additional.length, 6);
  assert.equal(calls.length, 4);
  assert.match(render(courseSection.DashboardCourses, { data, error: false, retry() {} }), /Show 6 more courses/);
  courseApi.dashboardLearning.mock.mockImplementation(async () => { calls.push('learning'); return emptyLearning; });
  calls = [];
  data = await courseLoader.loadDashboardCourses(signal);
  assert.deepEqual(calls, ['learning']);
  assert.match(render(courseSection.DashboardCourses, { data, error: false, retry() {} }), /Create a course/);
  courseApi.dashboardLearning.mock.mockImplementation(async () => ({ ...emptyLearning, completed_topics: 3 }));
  t.mock.method(courseApi, 'list', async () => [{ id: 'completed', title: 'Completed Biology', subject: 'Biology', status: 'active' }]);
  t.mock.method(courseApi, 'progress', async () => ({ course_id: 'completed', completed_required_topics: 3, required_topics: 3, percentage: 100 }));
  data = await courseLoader.loadDashboardCourses(signal);
  assert.equal(data.previews[0].completed, true);
  html = render(courseSection.DashboardCourses, { data, error: false, retry() {} });
  assert.match(html, /Completed Biology/);
  assert.match(html, /3 of 3 required topics/);
  assert.match(html, /href="\/learning\/courses\/completed"/);
  assert.doesNotMatch(html, /continue=1/);
  assert.ok(dashboardData.learningActions(empty, data, null, []).some(item => item.title === 'Revisit a completed course'));
  assert.match(render(courseSection.DashboardCourses, { data: null, error: true, retry() {} }), /Retry loading course learning/);
});

test('dated activity snapshots count returned real records and preserve links for incomplete records', () => {
  const earlier = { ...records[0], id: 'earlier', occurred_at: new Date(2030, 0, 3, 10).toISOString() };
  const latest = { ...records[1], occurred_at: new Date(2030, 0, 4, 10).toISOString() };
  const missing = { ...records[2], occurred_at: '' };
  const now = new Date(2030, 0, 4, 18);
  const week = dashboardData.weeklyActivity([latest, earlier, missing], now);
  assert.equal(week.length, 7);
  assert.equal(week.reduce((sum, item) => sum + item.count, 0), 2);
  assert.equal(week.at(-1).day, '2030-01-04');
  assert.match(render(sections.WeeklyActivity, { items: [latest, earlier, missing], now }), /Weekly recorded account events/);
  assert.match(render(sections.WeeklyActivity, { items: [latest, missing], now }), /at least two days/);
  const timeline = dashboardData.activityTimeline([missing, latest, earlier], learning.recent_activity);
  assert.equal(timeline.at(-1).timestamp, '');
  assert.ok(timeline.some(item => item.to === '/learning/courses/course-1?topic=membranes'));
  const html = render(sections.RecentActivity, { items: [missing, latest, earlier], courseEvents: learning.recent_activity });
  assert.match(html, /Date unavailable/);
  assert.match(html, /Lesson generated/);
  assert.match(html, /href="\/tutor"/);
});

test('revision recommendations display sample size, and analytics avoid learning-improvement claims', () => {
  const single = { assessments: performance.assessments, weak_subtopics: [{ subtopic: 'One question', correct_count: 0, question_count: 1, accuracy: 0 }, { subtopic: 'No sample', correct_count: 0, question_count: 0, accuracy: 0 }] };
  const revision = render(sections.RevisionPriorities, { performance: single });
  assert.match(revision, /1-question sample/);
  assert.doesNotMatch(revision, /No sample/);
  const chart = render(sections.AssessmentAnalytics, { performance: { ...performance, assessments: [...performance.assessments, { ...performance.assessments[0], id: 'other', topic: 'Algebra', accuracy: 90 }] }, summary: empty });
  assert.match(chart, /individual scores by topic/);
  assert.match(chart, /width:60%/);
  assert.match(chart, /width:90%/);
  assert.match(chart, /Not yet assessed/);
  assert.doesNotMatch(chart, /improvement|improved/);
  const tools = render(actions.DashboardQuickActions, { summary: saved });
  assert.match(tools, /1 Tutor conversation/);
  assert.match(tools, /1 study document/);
  assert.match(tools, /href="\/learning\/planner"/);
});
