import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createCourseApi } from '../src/services/courseApi.ts';
import { createCourseAttempt } from '../src/services/courseCreation.ts';
import { SessionApi } from '../src/services/session.ts';
import { courseView, nextTopic } from '../src/components/learning/courseView.ts';
import { layoutRoadmap } from '../src/components/learning/dagreLayout.ts';

const base = '/api/v1/courses';
const id = 'b5bd8be8-b51c-47f5-a65c-ddb1a925b276';
const prefs = {
  title: 'Python reporting', subject: 'Python', current_knowledge_level: 'Beginner',
  target_knowledge_level: 'Intermediate', learning_objective: 'Automate weekly reporting',
  duration_days: 21, daily_study_minutes: 25,
};
const node = (id, order, parent_id, prerequisite_ids = [], extra = {}) => ({
  id, order, parent_id, prerequisite_ids, title: id, kind: 'topic', required: true, status: 'not_started',
  description: 'Description', learning_objectives: ['Learning objective'], ...extra,
});
const graph = {
  course_id: id,
  nodes: [
    node('Stage', 1, null, [], { kind: 'stage' }),
    node('Values', 2, 'Stage'),
    node('Loops', 3, 'Stage', ['Values']),
    node('File handling', 4, 'Stage', ['Values'], { title: 'Extremely long topic '.repeat(7).trim() }),
  ],
  edges: [
    { id: 'a', source: 'Stage', target: 'Values', kind: 'hierarchy' },
    { id: 'b', source: 'Stage', target: 'Loops', kind: 'hierarchy' },
    { id: 'c', source: 'Stage', target: 'File handling', kind: 'hierarchy' },
    { id: 'd', source: 'Values', target: 'Loops', kind: 'prerequisite' },
    { id: 'e', source: 'Values', target: 'File handling', kind: 'prerequisite' },
  ],
  entry_topic_ids: ['Values'],
};
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem() {} } });
});

test('course operations use the authenticated client, exact methods and request bodies', async t => {
  const received = [];
  const saved = { ...prefs, id, status: 'active' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url);
    if (pathname.endsWith('/login')) return json({ access_token: 'first', student: { id: 'first' } });
    if (pathname.endsWith('/students/me')) return json({ id: 'first' });
    assert.equal(options.headers.get('Authorization'), 'Bearer first');
    assert.equal(options.credentials, 'include');
    received.push([options.method ?? 'GET', pathname + search, options.body && JSON.parse(options.body),
      options.headers.get('Idempotency-Key')]);
    if (search) return json([saved, { ...saved, id: 'second' }]);
    return json(saved);
  });
  const session = new SessionApi('http://localhost');
  await session.login('first@example.edu', 'password');
  const api = createCourseApi(session);
  assert.equal((await api.list(50, 10)).length, 2);
  await api.create(prefs, 'logical-request');
  await api.get(id);
  await api.roadmap(id);
  await api.progress(id);
  await api.topic(id, 'a/b');
  await api.setProgress(id, 'a/b', 'completed');
  await api.update(id, { duration_days: null });
  await api.archive(id);
  await api.resume(id);
  assert.deepEqual(received, [
    ['GET', base + '?limit=50&offset=10', undefined, null],
    ['POST', base, prefs, 'logical-request'],
    ['GET', base + '/' + id, undefined, null],
    ['GET', base + '/' + id + '/roadmap', undefined, null],
    ['GET', base + '/' + id + '/progress', undefined, null],
    ['GET', base + '/' + id + '/topics/a%2Fb', undefined, null],
    ['PUT', base + '/' + id + '/topics/a%2Fb/progress', { status: 'completed' }, null],
    ['PATCH', base + '/' + id, { duration_days: null }, null],
    ['POST', base + '/' + id + '/archive', undefined, null],
    ['POST', base + '/' + id + '/resume', undefined, null],
  ]);
});

test('creation retries reuse a key across mounts without storing preferences and isolate accounts', async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const attempt = createCourseAttempt('first', storage);
  const key = await attempt.keyFor(prefs);
  assert.match(key, /^[a-zA-Z0-9._-]{1,128}$/);
  assert.equal(await attempt.keyFor(prefs), key);
  assert.equal(await createCourseAttempt('first', storage).keyFor(prefs), key);
  assert.notEqual(await createCourseAttempt('second', storage).keyFor(prefs), key);
  assert.equal(JSON.stringify([...values]).includes(prefs.learning_objective), false);
  const refreshed = createCourseAttempt('first', storage);
  assert.notEqual(await refreshed.keyFor({ ...prefs, duration_days: null }), key);
  const current = await refreshed.keyFor(prefs);
  refreshed.finish(current);
  assert.notEqual(await refreshed.keyFor(prefs), current);
});

test('pending course requests cannot publish results into a different account', async t => {
  let account = 'first';
  let resolveRequest;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url.endsWith('/login')) return Promise.resolve(json({ access_token: account, student: { id: account } }));
    if (url.endsWith('/students/me')) return Promise.resolve(json({ id: options.headers.get('Authorization').slice(7) }));
    return new Promise(resolve => { resolveRequest = resolve; });
  });
  const session = new SessionApi('http://localhost');
  await session.login('first@example.edu', 'password');
  const waiting = createCourseApi(session).roadmap(id);
  account = 'second';
  await session.login('second@example.edu', 'password');
  resolveRequest(json(graph));
  await assert.rejects(waiting, { name: 'AbortError' });
  assert.equal(session.getSession().student.id, 'second');
});

test('roadmap layout keeps long titles apart and puts branch dependents below their connections', () => {
  const layout = layoutRoadmap(graph);
  assert.equal(layout.nodes.length, graph.nodes.length);
  assert.equal(layout.edges.length, graph.edges.length);
  const positions = new Map(layout.nodes.map(node => [node.node.id, node]));
  for (const { edge, path } of layout.edges) {
    const from = positions.get(edge.source);
    const to = positions.get(edge.target);
    assert.ok(from.y + from.height < to.y);
    assert.match(path, /^M /);
    assert.doesNotMatch(path, /NaN|Infinity/);
  }
  for (const [index, a] of layout.nodes.entries()) {
    assert.ok(a.x >= layout.bounds.x && a.y >= layout.bounds.y);
    assert.ok(a.x + a.width <= layout.bounds.width && a.y + a.height <= layout.bounds.height);
    for (const b of layout.nodes.slice(index + 1)) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    }
  }
  assert.ok(positions.get('File handling').height > positions.get('Loops').height);
  const loops = positions.get('Loops');
  const files = positions.get('File handling');
  assert.equal(loops.y + loops.height / 2, files.y + files.height / 2);
  assert.notEqual(positions.get('Loops').x, positions.get('File handling').x);
});

test('course views and continue use stored progress and prerequisites', () => {
  const course = { id, status: 'active' };
  const progress = { required_topics: 3, completed_required_topics: 1, percentage: 33.33 };
  assert.equal(courseView(course, progress), 'Active');
  assert.equal(courseView(course, { ...progress, completed_required_topics: 3, percentage: 100 }), 'Completed');
  assert.equal(courseView({ ...course, status: 'archived' }, progress), 'Archived');
  assert.equal(nextTopic(graph).id, 'Values');
  const updated = { ...graph, nodes: graph.nodes.map(item => item.id === 'Values' ? { ...item, status: 'completed' } : item) };
  assert.equal(nextTopic(updated).id, 'Loops');
});

test('accessible topic list exposes selection, hierarchy, and status', async () => {
  const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
  try {
    const { RoadmapList } = await server.ssrLoadModule('/src/components/learning/RoadmapList.tsx');
    const html = renderToStaticMarkup(h(RoadmapList, { nodes: graph.nodes, selectedId: 'Loops' }));
    assert.match(html, /<nav aria-label="Roadmap topics">|<nav aria-label="Roadmap topics" /);
    assert.match(html, /<ol.*Stage.*<ol.*Values.*aria-pressed="true".*Loops.*Not started/s);
    assert.match(html, /Extremely long topic/);
  } finally {
    await server.close();
  }
});
