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
let api, dashboardApi, Dashboard, AuthContext, sections;

before(async () => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } });
  server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  ({ api } = await server.ssrLoadModule('/src/services/api.ts'));
  ({ dashboardApi } = await server.ssrLoadModule('/src/services/dashboardApi.ts'));
  ({ Dashboard } = await server.ssrLoadModule('/src/pages/Dashboard.tsx'));
  ({ AuthContext } = await server.ssrLoadModule('/src/contexts/authContext.ts'));
  sections = await server.ssrLoadModule('/src/components/dashboard/DashboardSections.tsx');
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
  assert.match(scores, /href="\/quiz\?assessment=assessment%2F1"/);
  assert.match(scores, /width:60%/);
  assert.match(scores, /0\/2 correct · 0%/);
  assert.match(scores, /href="\/quiz\?topic=Cell\+membranes"/);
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
  assert.match(dashboard, /Welcome, Second Student/);
  assert.doesNotMatch(dashboard, /First Student|Cell biology/);
  for (const target of ['/tutor', '/quiz', '/daily-quizzes', '/profile']) assert.ok(dashboard.includes(`href="${target}"`));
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
