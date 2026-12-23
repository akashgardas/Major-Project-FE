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
  const done = once(child, 'exit', { signal: AbortSignal.timeout(5000) });
  child.kill();
  await done.catch(error => {
    if (error.name !== 'AbortError') throw error;
  });
}

async function connectBrowser(browserDir) {
  const portFile = join(browserDir, 'DevToolsActivePort');
  const port = await until('Chromium debugging port', () =>
    existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0],
  );
  const response = await fetch(`http://${host}:${port}/json/new?about:blank`, { method: 'PUT', signal: AbortSignal.timeout(10000) });
  const target = await response.json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    const openingTimeout = setTimeout(() => {
      socket.close();
      reject(new Error('Timed out connecting to Chromium DevTools'));
    }, 10000);
    socket.addEventListener('open', () => { clearTimeout(openingTimeout); resolveOpen(); }, { once: true });
    socket.addEventListener('error', error => { clearTimeout(openingTimeout); reject(error); }, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  socket.addEventListener('close', () => {
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('Chromium DevTools disconnected'));
    }
    pending.clear();
  });
  const send = (method, params = {}) => new Promise((resolveResponse, reject) => {
    if (socket.readyState !== WebSocket.OPEN) {
      reject(new Error('Chromium DevTools is unavailable'));
      return;
    }
    const messageId = ++id;
    const timer = setTimeout(() => {
      pending.delete(messageId);
      reject(new Error(`Chromium DevTools timed out on ${method}`));
    }, 15000);
    pending.set(messageId, { resolve: resolveResponse, reject, timer });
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

test('student dashboard, courses and planner work in Chromium against the isolated FastAPI app', { timeout: 270000 }, async () => {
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
    }, 90000).catch(error => {
      throw new Error(`${error.message}${backendErrors ? `\n${backendErrors}` : ''}`, { cause: error });
    });
    const origin = `http://${host}:${frontendPort}`;
    const apiOrigin = `http://${host}:${port}`;
    await until('FastAPI health endpoint', async () => {
      try { return (await fetch(`${apiOrigin}/api/v1/health`, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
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
    const click = async selector => {
      await until(selector, () => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`));
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    };
    const clickButton = async text => {
      const button = `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(text)} && !button.disabled)`;
      await until(text, () => evaluate(`!!(${button})`));
      await evaluate(`(${button}).click()`);
    };
    const fill = async (selector, value) => {
      await until(selector, () => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`));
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
      assert.equal(await includes('SOC-2 TYPE II'), false);
      await form({ '#reg-name': name, '#reg-email': email, '#reg-password': password, '#reg-confirm-password': password });
      await visible(`, ${name.split(' ')[0]}`);
      await visible(email.toLowerCase());
    };
    const login = async (email, name) => {
      await goto('/login');
      await visible('Welcome back');
      await form({ '#emailInput': email, '#passwordInput': password });
      await visible(`, ${name.split(' ')[0]}`);
    };
    async function assertEmpty() {
      await visible('Not yet assessed');
      await visible('Create a challenge');
      await visible('Complete an assessment to see your scores');
      await visible('Your completed quizzes, assessments, uploads and Tutor conversations will appear here.');
      const values = await evaluate(`Array.from(document.querySelectorAll('[aria-labelledby="learning-overview"] dd'), x => x.textContent)`);
      assert.deepEqual(values, ['0', 'Not yet assessed', '0', '0 days']);
    }

    await goto('/');
    await visible('Learn with intention.');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('a[href^="#"]'))
      .map(link => link.hash).filter(hash => !document.getElementById(hash.slice(1)))`), []);
    assert.equal(await includes('FERPA Compliant Privacy'), false);
    assert.equal(await includes('Coding Practice'), false);

    await login('legacy@example.edu', 'Legacy Student');
    await click('aside a[href="/profile"]');
    await visible('legacy-fixture');
    await visible('Account created');
    assert.equal(await evaluate('document.querySelector("time").dateTime'), '2020-04-02T00:00:00Z');

    await register('Avery Mason', 'AVERY@example.edu');
    await assertEmpty();
    assert.equal(await includes('Global search unavailable'), false);
    await click('aside a[href="/settings"]');
    await visible('Edit profile');
    await click('main a[href="/profile"]');
    await visible('Full name');
    await goto('/dashboard');
    await visible(', Avery');
    for (const [href, heading] of [['/quiz', 'AI Assessment'], ['/daily-quizzes', 'Daily Quizzes'], ['/tutor', 'AI Tutor']]) {
      await click(`${dashboardLink}[href="${href}"]`);
      await until(href, () => evaluate(`location.pathname === ${JSON.stringify(href)}`));
      await visible(heading);
      await goto('/dashboard');
      await visible(', Avery');
    }
    await click('aside a[href="/profile"]');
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
    await visible(', Avery');
    const previousPage = await evaluate('performance.timeOrigin');
    await page.send('Page.reload');
    await until('document reload', () => evaluate(`performance.timeOrigin > ${previousPage}`));
    await visible(', Avery');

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
      if (query.startsWith('href')) await clickButton('Study Materials');
      await visible(heading);
      await goto('/dashboard');
      await visible(', Avery');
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

    await click(`${dashboardLink}[href="/tutor"]`);
    await visible('AI-generated explanations without study documents.');
    await until('Tutor ready', () => evaluate('!document.querySelector("fieldset:has([name=tutor-mode])")?.disabled'));
    await evaluate(`[...document.querySelectorAll('.tutor-activity')].find(button => button.textContent.includes('Explain a Concept')).click()`);
    await until('prompt fills composer', () => evaluate(`document.querySelector('[aria-label="Ask the AI Tutor"]').value.includes("Explain")`));
    assert.equal(await evaluate(`document.querySelectorAll('.tutor-message').length`), 0);
    await fill('[aria-label="Ask the AI Tutor"]', 'What is a variable?');
    await click('button[aria-label="Send question"]');
    await visible('A variable represents an unknown value.');
    assert.equal(await includes('Retrieved Sources'), false);
    const general = await evaluate(`(async () => {
      const tutor = await import('/src/services/tutorApi.ts');
      return (await tutor.getConversations()).find(chat => chat.title === 'General Tutor chat');
    })()`);
    assert.deepEqual(general.document_ids, []);
    await goto(`/tutor?conversation=${general.id}`);
    await visible('A variable represents an unknown value.');
    assert.equal(await includes('AI-generated explanations without study documents.'), true);
    await clickButton('New Conversation');
    await click('input[name="tutor-mode"]:not(:checked)');
    await visible('Answers grounded in your selected study materials');
    await click('[aria-label="equations.txt"]');
    await fill('[aria-label="Ask the AI Tutor"]', 'Explain the study notes.');
    await click('button[aria-label="Send question"]');
    await visible('Retrieved Sources');

    await evaluate(`(async () => {
      const { dailyQuizApi } = await import('/src/services/dailyQuizApi.ts');
      await dailyQuizApi.cancel(${JSON.stringify(fixtures.challenge)});
    })()`);
    await click('aside a[href="/learning"]');
    await visible('Start your first course');
    await click('header a[href="/learning/new"]');
    await visible('New course');
    const courseFields = title => ({
      '[name="title"]': title,
      '[name="subject"]': 'Python',
      '[name="current_knowledge_level"]': 'Beginner',
      '[name="target_knowledge_level"]': 'Intermediate',
      '[name="learning_objective"]': 'Automate weekly reporting',
    });
    await evaluate(`(() => {
      const original = window.fetch.bind(window);
      const failures = [429, 502, 409];
      window.courseKeys = [];
      window.fetch = async (url, options) => {
        if (String(url).endsWith('/courses') && options.method === 'POST') {
          window.courseKeys.push(options.headers.get('Idempotency-Key'));
          if (failures.length) return new Response(JSON.stringify({ detail: 'Course generation is already in progress.' }), { status: failures.shift() });
          if (window.courseKeys.length === 4) {
            await original(url, options);
            await new Promise(resolve => { window.releaseCourseResponse = resolve; });
            throw new TypeError('Fixture connection lost after commit');
          }
        }
        return original(url, options);
      };
    })()`);
    await form(courseFields('Python reporting course'));
    await visible('Too many requests. Wait a moment and try again.');
    await clickButton('Retry generation');
    await visible('A valid roadmap could not be generated.');
    await clickButton('Retry generation');
    await visible('Course generation is already in progress.');
    await evaluate(`(() => {
      const button = document.querySelector('button[type="submit"]');
      button.click();
      button.click();
    })()`);
    await visible('Preparing your learning roadmap');
    await until('committed course response', () => evaluate('typeof window.releaseCourseResponse === "function"'));
    assert.equal(await evaluate('window.courseKeys.length'), 4);
    await evaluate('window.releaseCourseResponse()');
    await visible('The connection was interrupted.');
    await clickButton('Retry generation');
    await visible('Python reporting course');
    await until('roadmap nodes', () => evaluate('!!document.querySelector("[data-topic-id=loops]")'));
    assert.equal(await evaluate('new Set(window.courseKeys).size'), 1);
    const coursePath = await evaluate('location.pathname');
    assert.match(coursePath, /^\/learning\/courses\/[a-f0-9-]{36}$/);
    await until('React Flow connections', () => evaluate(`document.querySelectorAll('.react-flow path[data-kind="prerequisite"]').length === 3
      && document.querySelectorAll('.react-flow path[data-kind="hierarchy"]').length === 5`));
    assert.ok(await evaluate(`document.querySelector('.react-flow path[data-kind="prerequisite"]').hasAttribute('marker-end')`));
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.react-flow path[data-kind="hierarchy"]')).strokeDasharray`), '5px, 6px');
    assert.equal(await evaluate('document.querySelectorAll(".react-flow__node.draggable, .react-flow__edgeupdater").length'), 0);
    assert.ok(await evaluate('!!document.querySelector(".react-flow__minimap")'));
    const graphBackground = () => evaluate('getComputedStyle(document.querySelector(".react-flow")).backgroundColor');
    const initialBackground = await graphBackground();
    await click('#themeToggleBtn');
    await until('roadmap follows the selected theme', async () => (await graphBackground()) !== initialBackground);
    await click('#themeToggleBtn');
    await until('roadmap theme restored', async () => (await graphBackground()) === initialBackground);
    const getTransform = () => evaluate('document.querySelector(".react-flow__viewport")?.style.transform');
    const beforeZoom = await getTransform();
    await click('button[aria-label="Zoom in"]');
    await until('React Flow viewport zooms', async () => (await getTransform()) !== beforeZoom);
    const afterZoom = await getTransform();
    await clickButton('Fit to view');
    await until('fit resets viewport', async () => (await getTransform()) !== afterZoom);
    const pressEnter = async () => {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    };
    await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Expand roadmap').focus()`);
    await pressEnter();
    await until('interactive expanded graph', () => evaluate('!!document.querySelector("dialog[open] .react-flow__minimap")'));
    assert.equal(await evaluate('document.activeElement?.textContent'), 'Close expanded roadmap');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until('inline graph', () => evaluate('!!document.querySelector("[data-topic-id=values]") && !document.querySelector("dialog[open]")'));
    assert.equal(await evaluate('document.activeElement?.textContent'), 'Expand roadmap');
    await clickButton('Fit to view');
    const nodePoint = await until('topic square receives pointer input', () => evaluate(`(() => {
      const button = document.querySelector('[data-topic-id="loops"]');
      const rect = button?.getBoundingClientRect();
      if (!rect) return null;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return document.elementFromPoint(x, y)?.closest('button') === button ? { x, y } : null;
    })()`));
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...nodePoint, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...nodePoint, button: 'left', buttons: 0, clickCount: 1 });
    await until('selected graph topic', () => evaluate(`document.querySelector('aside[aria-label="Topic details"] h2')?.textContent === 'Iteration'`));
    await visible('Prerequisites');
    assert.equal(await evaluate(`(() => {
      document.querySelector('[data-topic-id="files"]').focus();
      return document.activeElement?.dataset.topicId;
    })()`), 'files');
    await pressEnter();
    await until('keyboard-selected graph topic', () => evaluate(`document.querySelector('aside[aria-label="Topic details"] h2')?.textContent === 'File parsing'`));
    await clickButton('List view');
    assert.equal(await evaluate(`!!document.querySelector('nav[aria-label="Roadmap topics"]')`), true);
    const setCourseTopicStatus = async (name, status) => {
      await evaluate(`[...document.querySelectorAll('nav[aria-label="Roadmap topics"] button')]
        .find(button => button.querySelector(".roadmap-list-title strong")?.textContent === ${JSON.stringify(name)}).click()`);
      await until(name, () => evaluate(`document.querySelector('aside[aria-label="Topic details"] h2')?.textContent === ${JSON.stringify(name)}`));
      await evaluate(`(() => {
        const select = document.querySelector('aside[aria-label="Topic details"] select');
        select.value = ${JSON.stringify(status)};
        select.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await visible('Topic progress saved.');
    };
    await setCourseTopicStatus('Values and types', 'completed');
    await visible('1 of 3 required topics');
    await clickButton('Graph view');
    await until('graph after progress update', () => evaluate('!!document.querySelector(".react-flow__pane")'));
    const beforePan = await getTransform();
    const pane = await evaluate(`(() => {
      const bounds = document.querySelector('.react-flow__pane').getBoundingClientRect();
      return { x: bounds.left + 30, y: bounds.top + 30 };
    })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...pane, button: 'left', buttons: 1, clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pane.x + 65, y: pane.y + 30, buttons: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pane.x + 65, y: pane.y + 30, button: 'left', buttons: 0, clickCount: 1 });
    await until('React Flow viewport pans', async () => (await getTransform()) !== beforePan);
    await page.send('Page.reload');
    await until('course page reloaded', () => evaluate('typeof window.courseKeys === "undefined"'));
    await visible('1 of 3 required topics');
    await until('selected topic restored', () => evaluate(`document.querySelector('aside[aria-label="Topic details"] select')?.value === 'completed'`));
    await until('completed node indicator', () => evaluate(`!!document.querySelector('.react-flow [data-topic-id="values"] [data-status="completed"]')`));
    const topicPath = `${coursePath}/topics/values`;
    await click(`a[href="${topicPath}"]`);
    await visible('Insufficient evidence');
    await clickButton('Generate lesson');
    await visible('Variables store values.');
    await visible('Code examples');
    assert.equal(await evaluate('Boolean(document.getElementById("lesson-fixture-script")) || window.lessonExecuted === true'), false);
    await goto(topicPath);
    await visible('Variables store values.');
    await click('a[href^="/tutor?course="]');
    await visible('Values and types');
    await fill('[aria-label="Ask the AI Tutor"]', 'Explain Python values in this topic.');
    await click('button[aria-label="Send question"]');
    await visible('A variable represents an unknown value.');
    await click(`a[href="${coursePath}?topic=values"]`);
    await click(`a[href="${topicPath}?action=assessment"]`);
    await visible('Configure topic assessment');
    assert.ok(await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Generate topic assessment').disabled`));
    await click('input[type="checkbox"]');
    await clickButton('Generate topic assessment');
    for (let number = 1; number <= 10; number++) {
      await visible(`Question ${number} of 10`);
      await click('input[type="radio"]');
      if (number < 10) await click('nav[aria-label="Question navigation"] button:last-child');
    }
    await clickButton('Submit Assessment');
    await clickButton('Confirm submission');
    await visible('Assessment results');
    await click(`a[href="${coursePath}?topic=values"]`);
    await click(`a[href="${topicPath}?action=assessment"]`);
    await visible('Assessment mastery');
    await visible('Mastered');
    await visible('10/10 correct (100%)');
    await click(`a[href="${topicPath}?action=practice"]`);
    await clickButton('Start Challenge');
    await visible('Day 1 of 7');
    await evaluate('window.confirm = () => true');
    await clickButton('Cancel challenge');
    await visible('Cancelled');
    await click('aside a[href="/dashboard"]');
    await visible('Continue learning');
    await visible('Recent learning activity');
    await goto(`${coursePath}?topic=values`);
    await clickButton('List view');
    await setCourseTopicStatus('Iteration', 'completed');
    await setCourseTopicStatus('File parsing', 'completed');
    await visible('3 of 3 required topics');
    await clickButton('Edit preferences');
    await fill('[name="title"]', 'Python reporting course updated');
    await clickButton('Save preferences');
    await visible('Course preferences saved.');
    await click('aside a[href="/learning"]');
    await visible('Python reporting course updated');
    await click('button[data-view="Completed"]');
    await visible('Python reporting course updated');
    await click('summary[aria-label="Course actions for Python reporting course updated"]');
    await clickButton('Archive');
    await visible('Course archived.');
    await click('button[data-view="Archived"]');
    await clickButton('Resume course');
    await visible('Course resumed.');
    await click('header a[href="/learning/new"]');
    await until('course creation form', () => evaluate('!!document.querySelector("[name=learning_objective]")'));
    await form(courseFields('Python analytics course'));
    await visible('Python analytics course');
    await visible('0 of 3 required topics');
    await click('aside a[href="/learning"]');
    await visible('Python analytics course');
    await click('button[data-view="Completed"]');
    await visible('Python reporting course updated');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto(coursePath);
    await until('mobile course list', () => evaluate(`!!document.querySelector('nav[aria-label="Roadmap topics"]')`));
    assert.equal(await evaluate('document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth'), true);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
    await goto('/learning');
    await visible('My Learning');
    await click('header a[href="/learning/planner"]');
    await until('planner form', () => evaluate('!!document.querySelector("#planner-objective")'));
    assert.equal(await includes('Sample learning workspace'), false);
    await fill('#planner-objective', 'Help me learn molecular geometry');
    await evaluate(`(() => {
      const failures = [429, 503];
      let stale = true;
      const original = window.fetch.bind(window);
      window.phase8Approvals = 0;
      window.fetch = async (url, options) => {
        if (String(url).endsWith('/planner/workflows') && options.method === 'POST' && failures.length) {
          return new Response(JSON.stringify({detail: 'Simulated outage'}), { status: failures.shift() });
        }
        if (String(url).endsWith('/continue') && stale) {
          stale = false;
          return new Response(JSON.stringify({detail: 'Simulated conflict'}), { status: 409 });
        }
        if (String(url).endsWith('/approve')) {
          window.phase8Approvals++;
          await new Promise(resolve => { window.phase8ReleaseApproval = resolve; });
        }
        return original(url, options);
      };
    })()`);
    await clickButton('Generate plan');
    await visible('Too many requests.');
    await clickButton('Generate plan');
    await visible('The learning service is temporarily unavailable.');
    await clickButton('Generate plan');
    await visible('Approval needed');
    await visible('No recent assessment scores');
    const planPath = await evaluate('location.pathname + location.search');
    assert.match(planPath, /^\/learning\?workflow=[0-9a-f-]{36}$/);
    assert.match(await evaluate('document.querySelector("li[aria-current=step]").innerText'), /Create a diagnostic assessment/);
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Approve and create assessment');
      button.click();
      button.click();
    })()`);
    await visible('Applying your approval');
    assert.equal(await evaluate('window.phase8Approvals'), 1);
    await evaluate('window.phase8ReleaseApproval()');
    await visible('Waiting for assessment submission');
    assert.equal(await evaluate('window.phase8Approvals'), 1);
    await clickButton('Continue plan');
    await visible('This action conflicts with the latest workflow state.');
    await until('workflow refreshed after conflict', () => evaluate(`![...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Continue plan').disabled`));
    await clickButton('Continue plan');
    await visible('Submit the diagnostic assessment before continuing this plan.');
    await click('aside a[href="/dashboard"]');
    await visible('Recent learning plans');
    await until('validated resume link', () => evaluate(`!!document.querySelector('section[aria-label="Resumable learning plans"] a')`));
    await click('section[aria-label="Resumable learning plans"] a');
    await visible('Open diagnostic assessment');
    await click('a[href^="/quiz?assessment="]');
    await visible('Question 1 of 5');
    for (let number = 1; number <= 5; number++) {
      await until(`assessment question ${number}`, () => includes(`Question ${number} of 5`));
      await click('input[type="radio"]');
      if (number < 5) await click('nav[aria-label="Question navigation"] button:last-child');
    }
    await clickButton('Submit Assessment');
    await clickButton('Confirm submission');
    await visible('Assessment results');
    await click(`a[href="${planPath}"]`);
    await visible('Continue plan');
    await clickButton('Continue plan');
    await visible('Diagnostic accuracy: 100%');
    await clickButton('Approve and create daily challenge');
    await visible('Applying your approval');
    await evaluate('window.phase8ReleaseApproval()');
    await visible('Open daily challenge');
    await click('a[href^="/daily-quizzes?challenge="]');
    await visible('Daily Quizzes');
    await visible('Day 1 of 7');
    await click('aside a[href="/learning"]');
    await click('header a[href="/learning/planner"]');
    await until('new planner form', () => evaluate('!!document.querySelector("#planner-objective")'));
    await fill('#planner-objective', 'Review amino acids');
    await clickButton('Generate plan');
    await visible('Approve and create assessment');
    await clickButton('Cancel plan');
    await visible('Cancelled');
    assert.equal(await includes('Approve and create assessment'), false);

    await register('Jordan Kim', 'jordan@example.edu');
    await assertEmpty();
    assert.equal(await includes('Avery Rivera'), false);
    assert.equal(await includes('Algebra notes chat'), false);
    assert.equal(await includes('Recent learning plans'), false);
    await goto(coursePath);
    await visible('This course is unavailable for the signed-in account.');
    assert.equal(await includes('Python reporting course updated'), false);
    await goto(topicPath);
    await visible('This topic could not be opened.');
    assert.equal(await includes('Variables store values.'), false);
    await goto('/learning/courses/invalid');
    await visible('This course link is invalid.');
    await goto(planPath);
    await visible('This plan is unavailable for the signed-in account.');
    assert.equal(await includes('molecular geometry'), false);
    await goto('/dashboard');
    await visible(', Jordan');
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
    await click('div.fixed.inset-y-0:not([inert]) a[href="/learning"]');
    await visible('Start your first course');
    await click('header a[href="/learning/planner"]');
    await until('mobile planner form', () => evaluate('!!document.querySelector("#planner-objective")'));
    assert.equal(await evaluate('document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth'), true);
  } finally {
    page?.close();
    await vite?.close();
    if (browser) await stop(browser);
    if (python) await stop(python);
    cleanupDirectory(browserDir, browserRoot, '.phase4-browser-ui-');
    cleanupDirectory(databaseDir, backend, '.phase4-browser-db-');
  }
});
