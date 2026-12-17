import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { buildProfileUpdate, toProfileForm } from '../src/profileForm.ts';
import { SessionApi } from '../src/services/session.ts';

const profilePath = '/api/v1/students/me';
const authPath = '/api/v1/auth';
const first = {
  id: 'first', name: 'First Student', email: 'first@example.edu', created_at: '2030-01-01T12:00:00Z',
  educational_level: null, interests: null, learning_goals: null, preferred_difficulty: null, daily_learning_target: null,
};
const second = { ...first, id: 'second', name: 'Second Student', email: 'second@example.edu' };

beforeEach(() => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  } });
  globalThis.window = Object.assign(new EventTarget(), {
    location: { href: 'http://localhost/profile' },
    history: { state: null, replaceState: (_state, _unused, url) => { window.location.href = String(url); } },
  });
});

function mockServer(t, respond) {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'include');
    return respond(new URL(url).pathname, options);
  });
}

function waitForProfile(api) {
  if (api.getSession().student) return Promise.resolve(api.getSession().student);
  return new Promise(resolve => {
    const unsubscribe = api.subscribe(() => {
      if (api.getSession().status !== 'loading') {
        unsubscribe();
        resolve(api.getSession().student);
      }
    });
  });
}

test('restores from the refresh cookie, fetches the profile, and publishes a saved update', async t => {
  localStorage.setItem('student', JSON.stringify(second));
  localStorage.setItem('access_token', 'obsolete-fixture');
  const api = new SessionApi('http://localhost:8000');
  const calls = [];
  mockServer(t, (path, options) => {
    calls.push([path, options.method ?? 'GET']);
    if (path === `${authPath}/refresh`) return Response.json({ access_token: 'first-token' });
    assert.equal(path, profilePath);
    assert.equal(options.headers.get('Authorization'), 'Bearer first-token');
    if (options.method === 'PATCH') {
      const update = JSON.parse(options.body);
      assert.deepEqual(update, { name: 'Updated Student', interests: ['Biology'], daily_learning_target: 25 });
      return Response.json({ ...first, ...update });
    }
    return Response.json(first);
  });
  api.initialize();
  assert.equal(api.getSession().student, null);
  assert.deepEqual(await waitForProfile(api), first);
  const updated = await api.updateProfile({ name: 'Updated Student', interests: ['Biology'], daily_learning_target: 25 });
  assert.deepEqual(api.getSession().student, updated);
  assert.deepEqual(calls, [[`${authPath}/refresh`, 'POST'], [profilePath, 'GET'], [profilePath, 'PATCH']]);
  assert.equal(localStorage.getItem('student'), null);
  assert.equal(localStorage.getItem('access_token'), null);
});

test('registration sends the supplied name and email and uses the profile for a new student', async t => {
  const api = new SessionApi('http://localhost:8000');
  mockServer(t, (path, options) => {
    if (path === `${authPath}/register`) {
      assert.deepEqual(JSON.parse(options.body), { name: first.name, email: first.email, password: 'test-password' });
      return Response.json({ student: first, access_token: 'first-token' }, { status: 201 });
    }
    assert.equal(path, profilePath);
    return Response.json(first);
  });
  await api.register(first.name, first.email, 'test-password');
  assert.deepEqual(api.getSession().student, first);
});

test('refreshes an expired token once across concurrent requests and clears an expired session', async t => {
  const api = new SessionApi('http://localhost:8000');
  let refreshes = 0;
  mockServer(t, (path, options) => {
    if (path === `${authPath}/login`) return Response.json({ student: first, access_token: 'expired' });
    if (path === `${authPath}/refresh`) {
      refreshes++;
      return refreshes === 1 ? Response.json({ access_token: 'renewed' }) : Response.json({}, { status: 401 });
    }
    if (path === profilePath) return Response.json(first);
    if (path === '/private' && options.headers.get('Authorization') === 'Bearer renewed') return Response.json('ok');
    return Response.json({}, { status: 401 });
  });
  await api.login(first.email, 'test-password');
  assert.deepEqual(await Promise.all([api.request('/private'), api.request('/private')]), ['ok', 'ok']);
  assert.equal(refreshes, 1);
  await assert.rejects(api.request('/expired'), { status: 401 });
  assert.equal(api.getSession().status, 'anonymous');
});

test('discards a previous student’s pending profile response on account switch', async t => {
  const api = new SessionApi('http://localhost:8000');
  const pendingUpdate = Promise.withResolvers();
  mockServer(t, (path, options) => {
    if (path === `${authPath}/login`) {
      const student = JSON.parse(options.body).email === first.email ? first : second;
      return Response.json({ student, access_token: student.id });
    }
    if (options.method === 'PATCH') return pendingUpdate.promise;
    return Response.json(options.headers.get('Authorization') === 'Bearer first' ? first : second);
  });
  await api.login(first.email, 'test-password');
  const update = api.updateProfile({ name: 'Old account change' });
  const switching = api.login(second.email, 'test-password');
  assert.deepEqual(api.getSession(), { status: 'loading', student: null });
  await switching;
  pendingUpdate.resolve(Response.json({ ...first, name: 'Old account change' }));
  await assert.rejects(update, { name: 'AbortError' });
  assert.deepEqual(api.getSession().student, second);
});

test('does not replay a profile write when a refresh cookie belongs to another student', async t => {
  const api = new SessionApi('http://localhost:8000');
  let writes = 0;
  mockServer(t, (path, options) => {
    if (path === `${authPath}/login`) return Response.json({ student: first, access_token: 'first' });
    if (path === `${authPath}/refresh`) return Response.json({ access_token: 'second' });
    if (options.method === 'PATCH') {
      writes++;
      return Response.json({}, { status: 401 });
    }
    return Response.json(options.headers.get('Authorization') === 'Bearer first' ? first : second);
  });
  await api.login(first.email, 'test-password');
  await assert.rejects(api.updateProfile({ name: 'Old account change' }), { name: 'AbortError' });
  assert.equal(writes, 1);
  assert.deepEqual(api.getSession().student, second);
});

test('scrubs the Google callback URL and clears the local session even when logout fails', async t => {
  window.location.href = 'http://localhost/dashboard?token=oauth-fixture&auth=google#section';
  const api = new SessionApi('http://localhost:8000');
  mockServer(t, (path, options) => {
    if (path === `${authPath}/logout`) throw new TypeError('Network unavailable');
    if (path === `${authPath}/refresh`) return Response.json({ access_token: 'cookie-fixture' });
    assert.equal(path, profilePath);
    assert.equal(options.headers.get('Authorization'), 'Bearer cookie-fixture');
    return Response.json(first);
  });
  api.initialize();
  assert.equal(window.location.href, 'http://localhost/dashboard#section');
  assert.deepEqual(await waitForProfile(api), first);
  await assert.rejects(api.logout(), TypeError);
  const reloaded = new SessionApi('http://localhost:8000');
  reloaded.initialize();
  assert.deepEqual(reloaded.getSession(), { status: 'anonymous', student: null });
});

test('a sign-in or sign-out in another tab drops the current profile immediately', async t => {
  const api = new SessionApi('http://localhost:8000');
  let cookieOwner = first;
  mockServer(t, path => {
    if (path === `${authPath}/refresh`) return Response.json({ access_token: cookieOwner.id });
    assert.equal(path, profilePath);
    return Response.json(cookieOwner);
  });
  api.initialize();
  assert.deepEqual(await waitForProfile(api), first);
  const signalTab = newValue => window.dispatchEvent(Object.assign(new Event('storage'), {
    key: 'learnsphere:session', newValue,
  }));
  cookieOwner = second;
  signalTab('signed-in:fixture');
  assert.equal(api.getSession().student, null);
  assert.deepEqual(await waitForProfile(api), second);
  signalTab('signed-out:fixture');
  assert.deepEqual(api.getSession(), { status: 'anonymous', student: null });
});

test('shared authenticated requests leave multipart boundaries to the browser', async t => {
  const api = new SessionApi('http://localhost:8000');
  mockServer(t, (path, options) => {
    if (path === `${authPath}/login`) return Response.json({ student: first, access_token: 'first-token' });
    if (path === profilePath) return Response.json(first);
    assert.equal(path, '/api/v1/tutor/documents/upload');
    assert.equal(options.headers.get('Authorization'), 'Bearer first-token');
    assert.equal(options.headers.has('Content-Type'), false);
    assert.ok(options.body instanceof FormData);
    return Response.json({ documents: [] });
  });
  await api.login(first.email, 'test-password');
  const form = new FormData();
  form.append('files', new Blob(['fixture']), 'study.txt');
  assert.deepEqual(await api.request('/api/v1/tutor/documents/upload', { method: 'POST', body: form }), { documents: [] });
});

test('profile form uses only editable fields, preserves omissions, and supports clearing preferences', () => {
  const original = toProfileForm({ ...first, interests: ['History'], daily_learning_target: 60 });
  const parsed = buildProfileUpdate({
    ...original, name: '  Updated Student  ', interests: '\n ', preferred_difficulty: 'medium',
    daily_learning_target: '', learning_goals: ' Improve writing ',
  }, original);
  assert.deepEqual(parsed, {
    errors: {},
    update: { name: 'Updated Student', interests: null, preferred_difficulty: 'medium',
      daily_learning_target: null, learning_goals: 'Improve writing' },
  });
  const invalid = buildProfileUpdate({
    ...original, name: ' ', interests: 'x'.repeat(81), daily_learning_target: '1.5',
  }, original);
  assert.deepEqual(Object.keys(invalid.errors), ['name', 'interests', 'daily_learning_target']);
});
