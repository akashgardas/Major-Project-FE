import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { createPlannerApi } from '../src/services/plannerApi.ts';
import { isResumable, isWorkflowId, plannerAssessmentLink, plannerChallengeLink, plannerLink,
  recentWorkflowIds, rememberWorkflow } from '../src/services/plannerLinks.ts';
import { SessionApi } from '../src/services/session.ts';

const id = 'fa12d01a-4278-4a11-89df-d25db71c2913';
const base = '/api/v1/planner/workflows';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

beforeEach(() => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } });
});

test('planner operations use the centralized authenticated client and exact endpoint bodies', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    if (path === '/api/v1/auth/login') return json({ access_token: 'student-token', student: { id: 'first' } });
    if (path === '/api/v1/students/me') return json({ id: 'first' });
    assert.equal(options.credentials, 'include');
    assert.equal(options.headers.get('Authorization'), 'Bearer student-token');
    calls.push([path, options.method ?? 'GET', options.body ? JSON.parse(options.body) : undefined]);
    return json({ id, status: 'awaiting_approval' });
  });
  const session = new SessionApi('http://localhost');
  await session.login('first@example.edu', 'password');
  const planner = createPlannerApi(session);
  const payload = { objective: 'Help me improve in algebra', workflow_type: 'improve_topic' };
  assert.equal((await planner.create(payload)).id, id);
  await planner.get(id);
  await planner.approve(id, 'generate_assessment');
  await planner.resume(id);
  await planner.cancel(id);
  assert.deepEqual(calls, [
    [base, 'POST', payload], [`${base}/${id}`, 'GET', undefined],
    [`${base}/${id}/approve`, 'POST', { step_id: 'generate_assessment' }],
    [`${base}/${id}/continue`, 'POST', undefined], [`${base}/${id}/cancel`, 'POST', undefined],
  ]);
});

test('planner request is discarded when the authenticated account changes', async t => {
  let token = 'first';
  let reply;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    const path = new URL(url).pathname;
    if (path === '/api/v1/auth/login') return Promise.resolve(json({ access_token: token, student: { id: token } }));
    if (path === '/api/v1/students/me') return Promise.resolve(json({ id: options.headers.get('Authorization').split(' ')[1] }));
    return new Promise(resolve => { reply = resolve; });
  });
  const session = new SessionApi('http://localhost');
  await session.login('first@example.edu', 'password');
  const pending = createPlannerApi(session).get(id);
  token = 'second';
  await session.login('second@example.edu', 'password');
  reply(json({ id, objective: 'First student plan' }));
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(session.getSession().student.id, 'second');
});

test('resumable IDs are bounded and isolated by account', () => {
  for (let index = 0; index < 6; index++) rememberWorkflow('first', id.replace(/.$/, String(index)));
  rememberWorkflow('first', id);
  rememberWorkflow('first', id);
  assert.equal(recentWorkflowIds('first').length, 5);
  assert.equal(recentWorkflowIds('first')[0], id);
  assert.deepEqual(recentWorkflowIds('second'), []);
  assert.equal(isWorkflowId('not-a-workflow'), false);
  for (const state of ['running', 'awaiting_student', 'awaiting_approval']) assert.ok(isResumable(state));
  for (const state of ['completed', 'failed', 'cancelled', 'expired']) assert.equal(isResumable(state), false);
  assert.equal(plannerLink(id), `/learning?workflow=${id}`);
  assert.equal(plannerAssessmentLink('a/b', id), `/quiz?assessment=a%2Fb&workflow=${id}`);
  assert.equal(plannerChallengeLink('c/d'), '/daily-quizzes?challenge=c%2Fd');
});

test('workflow rendering uses ordered steps, saved results and terminal status', async () => {
  const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  try {
    const { WorkflowDetails } = await server.ssrLoadModule('/src/components/planner/WorkflowDetails.tsx');
    const workflow = {
      id, topic: 'Algebra', objective: 'Improve at equations', workflow_type: 'personalized_action_plan',
      status: 'awaiting_student', current_step: 'get_assessment_results',
      completed_actions: ['get_learning_performance', 'generate_assessment'],
      recommendations: ['Submit the diagnostic'], errors: [],
      plan: [
        { id: 'get_learning_performance', status: 'completed',
          result: { recent_performance: [], weak_subtopics: [] } },
        { id: 'generate_assessment', status: 'completed', result: { id: 'diagnostic-a' } },
        { id: 'get_assessment_results', status: 'awaiting_student', result: null },
      ],
    };
    const render = value => renderToStaticMarkup(h(MemoryRouter, {}, h(WorkflowDetails, { workflow: value })));
    const pending = render(workflow);
    assert.match(pending, /Waiting for assessment submission/);
    assert.match(pending, /Analyze learning performance.*Create a diagnostic assessment.*Analyze diagnostic results/s);
    assert.match(pending, /aria-current="step"/);
    assert.match(pending, /No recent assessment scores/);
    assert.match(pending, /assessment=diagnostic-a&amp;workflow=/);
    assert.doesNotMatch(pending, /Diagnostic accuracy/);
    const expired = render({ ...workflow, status: 'expired', current_step: null });
    assert.match(expired, /This plan has expired/);
    assert.doesNotMatch(expired, /aria-current="step"/);
    const failed = render({ ...workflow, status: 'failed', errors: [{ code: 'generation_failed', message: 'Service unavailable' }] });
    assert.match(failed, /role="alert".*Service unavailable/s);
  } finally {
    await server.close();
  }
});
import { objectiveSuggestions, workflowProgress, filterPlans, workflowDescriptions } from '../src/components/planner/plannerPresentation.ts';

test('planner suggestions populate supported objectives without executing a workflow', () => {
  const suggestions = objectiveSuggestions('Linear algebra', 'Eigenvalues');
  assert.equal(suggestions.length, 4);
  assert.equal(suggestions[1].topic, 'Eigenvalues');
  assert.equal(suggestions[3].kind, 'recommend_daily_challenge');
  assert.equal(objectiveSuggestions()[0].topic, '');
  assert.equal(Object.keys(workflowDescriptions).length, 6);
  assert.ok(suggestions.every(value => value.objective.length <= 600 && value.topic.length <= 300));
});

test('progress uses recorded steps and history filters actual records', () => {
  const plan = { objective:'Review algebra', topic:'Algebra', status:'awaiting_approval', plan:[{status:'completed'},{status:'awaiting_approval'},{status:'planned'}] };
  assert.deepEqual(workflowProgress(plan), { completed:1, total:3 });
  assert.deepEqual(filterPlans([plan], ' ALGEBRA ', 'awaiting_approval'), [plan]);
  assert.deepEqual(filterPlans([plan], 'algebra', 'completed'), []);
  assert.deepEqual(workflowProgress({plan:[]}), {completed:0,total:0});
});
