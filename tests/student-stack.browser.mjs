import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as reservePort } from 'node:net';
import { basename, dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'vite';

const frontend = process.cwd();
const backend = resolve(frontend, '../Major-Project-BE(old)/Backend');
const password = 'FixtureOnly123!';
const chrome = process.env.LEARNSPHERE_TEST_BROWSER ??
  ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
    .find(candidate => existsSync(candidate));
const host = '127.0.0.1';

async function until(label, check, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    let result;
    try {
      result = await check();
    } catch (error) {
      if (!/execution context|navigated/i.test(error.message)) throw error;
    }
    if (result) return result;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function unusedPort() {
  const server = reservePort();
  server.listen(0, host);
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolveClose => server.close(resolveClose));
  return port;
}

function cleanupDirectory(directory, root, prefix) {
  assert.equal(dirname(directory), root);
  assert.ok(basename(directory).startsWith(prefix));
  rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

async function stop(child) {
  if (child?.exitCode !== null || child.signalCode) return;
  const done = once(child, 'exit');
  child.kill();
  await done;
}

async function connectBrowser(browserDir) {
  const portFile = join(browserDir, 'DevToolsActivePort');
  const port = await until('Chromium debugging port', () =>
    existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0],
  );
  const response = await fetch(`http://${host}:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await response.json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    socket.addEventListener('open', resolveOpen, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolveResponse, reject) => {
    pending.set(++id, { resolve: resolveResponse, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['https://*', 'http://localhost:*'] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  return {
    close: () => socket.close(),
    send,
    evaluate: async expression => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    },
  };
}

test('student dashboard and profile work in Chromium against the isolated FastAPI app', { timeout: 180000 }, async () => {
  assert.ok(chrome && existsSync(chrome), 'Set LEARNSPHERE_TEST_BROWSER to a Chromium executable.');
  const databaseDir = mkdtempSync(join(backend, '.phase4-browser-db-'));
  const browserRoot = join(frontend, 'node_modules');
  const browserDir = mkdtempSync(join(browserRoot, '.phase4-browser-ui-'));
  let python, browser, vite, page;
  try {
    const frontendPort = await unusedPort();
    const args = ['-B', join(backend, 'tests/serve_student_integration.py'), '--workspace', databaseDir, '--frontend-port', String(frontendPort)];
    if (process.env.LEARNSPHERE_TEST_PG_PORT) args.push('--postgres-port', process.env.LEARNSPHERE_TEST_PG_PORT);
    python = spawn(process.env.LEARNSPHERE_TEST_PYTHON ?? 'python', args, { windowsHide: true });
    let startup = '';
    let backendErrors = '';
    python.stdout.on('data', chunk => { startup += chunk; });
    python.stderr.on('data', chunk => { backendErrors += chunk; });
    const port = await until('FastAPI fixture', () => {
      if (python.exitCode !== null) throw new Error(`FastAPI fixture stopped: ${backendErrors}`);
      return startup.match(/FIXTURE_PORT=(\d+)/)?.[1];
    }, 20000);
    const origin = `http://${host}:${frontendPort}`;
    const apiOrigin = `http://${host}:${port}`;
    await until('FastAPI health endpoint', async () => {
      try { return (await fetch(`${apiOrigin}/api/v1/health`)).ok; } catch { return false; }
    });
    vite = await createServer({ server: { host, port: frontendPort, strictPort: true, watch: null, hmr: false },
      define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiOrigin) } });
    await vite.listen();
    const sandboxOptions = process.env.LEARNSPHERE_TEST_BROWSER_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
    browser = spawn(chrome, [
      '--headless=new', ...sandboxOptions, '--disable-gpu', '--disable-software-rasterizer', '--disable-background-networking',
      '--no-first-run', '--lang=en-US', '--remote-debugging-port=0', `--user-data-dir=${browserDir}`, 'about:blank',
    ], { windowsHide: true, stdio: 'ignore' });
    page = await connectBrowser(browserDir);

    const evaluate = page.evaluate;
    const goto = path => page.send('Page.navigate', { url: origin + path });
    const includes = text => evaluate(`document.body?.innerText.includes(${JSON.stringify(text)}) ?? false`);
    const visible = text => until(text, () => includes(text));
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const fill = async (selector, value) => {
      await evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); element.focus(); element.select(); })()`);
      await page.send('Input.insertText', { text: value });
    };
    const form = async fields => {
      for (const [selector, value] of Object.entries(fields)) await fill(selector, value);
      await click('button[type="submit"]');
    };
    const dashboardLink = '[aria-label="Quick actions"] a';
    const register = async (name, email) => {
      await goto('/register');
      await visible('Create an account');
      await click('#terms-check');
      await form({ '#reg-name': name, '#reg-email': email, '#reg-password': password, '#reg-confirm-password': password });
      await visible(`Welcome, ${name}`);
      await visible(email.toLowerCase());
    };
    const login = async (email, name) => {
      await goto('/login');
      await visible('Welcome back');
      await form({ '#emailInput': email, '#passwordInput': password });
      await visible(`Welcome, ${name}`);
    };
    async function assertEmpty() {
      await visible('Not yet assessed');
      await visible('Create a challenge');
      await visible('Complete an assessment to see your scores');
      await visible('Your completed quizzes, assessments, uploads and Tutor conversations will appear here.');
      const values = await evaluate(`Array.from(document.querySelectorAll('[aria-labelledby="learning-overview"] dd'), x => x.textContent)`);
      assert.deepEqual(values, ['0', 'Not yet assessed', '0', '0 days', '0', '0']);
    }

    await login('legacy@example.edu', 'Legacy Student');
    await click(`${dashboardLink}[href="/profile"]`);
    await visible('legacy-fixture');
    await visible('Account created');
    assert.equal(await evaluate('document.querySelector("time").dateTime'), '2020-04-02T00:00:00Z');

    await register('Avery Mason', 'AVERY@example.edu');
    await assertEmpty();
    for (const [href, heading] of [['/quiz', 'AI Assessment'], ['/daily-quizzes', 'Daily Quizzes'], ['/tutor', 'AI Tutor']]) {
      await click(`${dashboardLink}[href="${href}"]`);
      await until(href, () => evaluate(`location.pathname === ${JSON.stringify(href)}`));
      await visible(heading);
      await goto('/dashboard');
      await visible('Welcome, Avery Mason');
    }
    await click(`${dashboardLink}[href="/profile"]`);
    await visible('Full name');
    const nameInput = await evaluate(`[...document.querySelectorAll('label')].find(label => label.textContent === 'Full name').htmlFor`);
    await fill(`[id="${nameInput}"]`, 'Avery Rivera');
    await click('button[type="submit"]');
    await visible('Profile saved.');
    assert.match(await evaluate('document.querySelector("aside").innerText'), /Avery Rivera/);
    assert.match(await evaluate('document.querySelector("header").innerText'), /Avery Rivera/);
    await click('button[aria-label="Account menu"]');
    await visible('avery@example.edu');
    await click('aside a[href="/dashboard"]');
    await visible('Welcome, Avery Rivera');
    const previousPage = await evaluate('performance.timeOrigin');
    await page.send('Page.reload');
    await until('document reload', () => evaluate(`performance.timeOrigin > ${previousPage}`));
    await visible('Welcome, Avery Rivera');

    const fixtures = await evaluate(`(async () => {
      const { api } = await import('/src/services/api.ts');
      const { dailyQuizApi: daily } = await import('/src/services/dailyQuizApi.ts');
      const tutor = await import('/src/services/tutorApi.ts');
      const answers = (questions, correct) => questions.map((q, index) => ({ question_id: q.id, selected_option: index < correct ? 0 : 1 }));
      const assessments = [];
      for (const [topic, correct] of [['Linear equations', 3], ['Polynomial equations', 4]]) {
        const assessment = await api.generateAssessment({ topic, difficulty: 'medium', question_count: 5 });
        if (assessment.questions.some(q => 'correct_option' in q)) throw new Error('Answer key returned before assessment submission');
        const result = await api.submitAssessment(assessment.id, answers(assessment.questions, correct));
        if (result.correct_count !== correct) throw new Error('Assessment score mismatch');
        assessments.push(assessment.id);
      }
      await api.generateAssessment({ topic: 'Pending assessment', difficulty: 'easy', question_count: 5 });
      const challenge = await daily.create({ topic: 'Daily algebra', difficulty: 'easy', duration_days: 7, questions_per_day: 1, timezone: 'UTC' });
      const yesterday = await daily.today();
      if ('correct_option' in yesterday.questions[0]) throw new Error('Answer key returned before quiz submission');
      await daily.submit(yesterday.id, answers(yesterday.questions, 1));
      const uploaded = await tutor.uploadDocuments([new File(['Study fixture'], 'equations.txt', { type: 'text/plain' })]);
      const chat = await tutor.createConversation([uploaded.documents[0].id], 'Algebra notes chat');
      await tutor.sendMessage(chat.id, 'What is a variable?');
      return { assessments, challenge: challenge.id, yesterday: yesterday.id, chat: chat.id };
    })()`);
    await fetch(`${apiOrigin}/__fixture/next-day`, { method: 'POST' });
    await goto('/dashboard');
    await visible('Day 2 of 7');
    await click('[aria-labelledby="daily-challenge"] a[href*="today=1"]');
    await visible('Submit quiz');
    await evaluate(`(async () => {
      const { dailyQuizApi } = await import('/src/services/dailyQuizApi.ts');
      const quiz = await dailyQuizApi.today();
      await dailyQuizApi.submit(quiz.id, [{ question_id: quiz.questions[0].id, selected_option: 1 }]);
    })()`);

    await goto('/dashboard');
    await visible('2 of 7 daily quizzes completed');
    const analytics = await evaluate(`(async () => {
      const { dashboardApi } = await import('/src/services/dashboardApi.ts');
      const signal = new AbortController().signal;
      return [await dashboardApi.summary(signal), await dashboardApi.performance(signal), await dashboardApi.activity(signal)];
    })()`);
    const [summary, performance, activity] = analytics;
    assert.deepEqual(
      [summary.completed_assessments, summary.average_assessment_percentage, summary.completed_daily_quizzes,
        summary.current_daily_quiz_streak, summary.longest_daily_quiz_streak, summary.daily_quiz_accuracy,
        summary.uploaded_documents, summary.tutor_conversations, summary.active_challenge.progress_percent],
      [2, 70, 2, 2, 2, 50, 1, 1, 28.57],
    );
    assert.deepEqual(performance.assessments.map(item => item.accuracy), [80, 60]);
    assert.deepEqual(performance.weak_subtopics, [{ subtopic: 'Equations', correct_count: 7, question_count: 10, accuracy: 70 }]);
    assert.deepEqual(new Set(activity.map(item => item.type)),
      new Set(['assessment_completed', 'daily_quiz_completed', 'document_uploaded', 'tutor_conversation']));
    assert.ok(activity.every((item, index) => !index || Date.parse(item.occurred_at) <= Date.parse(activity[index - 1].occurred_at)));
    for (const [query, heading] of [
      [`assessment=${fixtures.assessments[0]}`, 'Assessment results'],
      [`quiz=${fixtures.yesterday}`, 'Daily quiz results'],
      [`conversation=${fixtures.chat}`, 'A variable represents an unknown value.'],
      ['href="/tutor"', 'equations.txt'],
    ]) {
      const selector = query.startsWith('href') ? `a[${query}]` : `a[href*="${query}"]`;
      await until(query, () => evaluate(`!!document.querySelector(${JSON.stringify(`[aria-labelledby="recent-activity"] ${selector}`)})`));
      await click(`[aria-labelledby="recent-activity"] ${selector}`);
      await visible(heading);
      await goto('/dashboard');
      await visible('Welcome, Avery Rivera');
    }
    await until('unread quiz notifications', () => evaluate('!!document.querySelector(\'button[aria-label*="unread"]\')'));
    await click('button[aria-label*="unread"]');
    await visible('Mark all as read');
    await evaluate(`[...document.querySelectorAll('section[aria-label="Notifications"] button')]
      .find(button => button.textContent === 'Mark all as read').click()`);
    await until('cleared notification badge', () => evaluate('!!document.querySelector(\'button[aria-label="Notifications"]\')'));

    await click('aside button');
    await visible('Welcome back');
    await until('cleared refresh cookie', async () => {
      const { cookies } = await page.send('Network.getCookies', { urls: [apiOrigin] });
      return !cookies.some(cookie => cookie.name === 'refresh_token');
    });
    await goto('/dashboard');
    await visible('Welcome back');
    await login('avery@example.edu', 'Avery Rivera');
    await visible('28.57%');
    await register('Jordan Kim', 'jordan@example.edu');
    await assertEmpty();
    assert.equal(await includes('Avery Rivera'), false);
    assert.equal(await includes('Algebra notes chat'), false);
    assert.equal(await evaluate(`(async () => {
      const { api } = await import('/src/services/api.ts');
      try { await api.getAssessmentResults(${JSON.stringify(fixtures.assessments[0])}); }
      catch (error) { return error.status; }
    })()`), 404);

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    const dark = await evaluate('document.documentElement.classList.contains("dark")');
    await click('#themeToggleBtn');
    assert.notEqual(await evaluate('document.documentElement.classList.contains("dark")'), dark);
    await click('button[aria-label="Toggle mobile menu"]');
    assert.ok(await evaluate('!!document.querySelector("div.fixed.inset-y-0:not([inert]) aside")'));
  } finally {
    page?.close();
    await vite?.close();
    if (browser) await stop(browser);
    if (python) await stop(python);
    cleanupDirectory(browserDir, browserRoot, '.phase4-browser-ui-');
    cleanupDirectory(databaseDir, backend, '.phase4-browser-db-');
  }
});
