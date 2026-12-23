import '../components/dailyQuiz/practice.css';
import { PracticeBanner, PracticeMetrics, PracticeHistory } from '../components/dailyQuiz/PracticeCentre';
import { suggestedTopics } from '../components/dailyQuiz/practiceData';
import { dashboardApi } from '../services/dashboardApi';
import { coursesApi } from '../services/api';
import type { DashboardSummary } from '../types/dashboard';
import { LoadingState, Skeleton } from '../components/ui/LoadingState';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { queryTopicReference, roadmapTopicLink } from '../components/learning/topicLinks';
import { ChallengeSetup } from '../components/dailyQuiz/ChallengeSetup';
import { ChallengeDashboard } from '../components/dailyQuiz/ChallengeDashboard';
import { DailyQuizAttempt, DailyQuizReview } from '../components/dailyQuiz/DailyQuizSession';
import { panel, primary, secondary } from '../components/dailyQuiz/styles';
import { dailyQuizApi, hasApiStatus, notificationRefreshEvent } from '../services/dailyQuizApi';
import type { AssessmentAnswer } from '../types/assessment';
import type { Challenge, ChallengeDetail, DailyQuiz, DailyQuizResult } from '../types/dailyQuiz';

const historyPageSize = 15;
const quizPageSize = 100;
type Dashboard = { active: Challenge | null; history: Challenge[]; hasMore: boolean; detail: ChallengeDetail | null };
type DashboardRequest = { key: string; data: Dashboard } | { key: string; error: string };
type Session = { kind: 'attempt'; quiz: DailyQuiz } | { kind: 'review'; result: DailyQuizResult };

async function loadDashboard(selectedId: string | null, signal: AbortSignal): Promise<Dashboard> {
  const active = await dailyQuizApi.active(signal);
  const firstPage = await dailyQuizApi.challenges(historyPageSize + 1, 0, signal);
  const id = selectedId ?? active?.id ?? firstPage[0]?.id;
  let detail = null;
  if (id) {
    detail = await dailyQuizApi.challenge(id, quizPageSize, 0, signal);
    const quizzes = [...detail.quizzes];
    let received = quizzes.length;
    while (received === quizPageSize) {
      const page = await dailyQuizApi.challenge(id, quizPageSize, quizzes.length, signal);
      received = page.quizzes.length;
      quizzes.push(...page.quizzes);
    }
    detail = { ...detail, quizzes };
  }
  return { active, history: firstPage.slice(0, historyPageSize), hasMore: firstPage.length > historyPageSize, detail };
}

function errorText(error: unknown) {
  if (error instanceof TypeError) return 'Could not reach the server. Check your connection and try again.';
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

async function loadQuizReview(id: string, challengeId?: string, signal?: AbortSignal): Promise<Session> {
  const result = await dailyQuizApi.results(id, signal);
  if (challengeId && result.challenge_id !== challengeId) throw new Error('This quiz does not belong to the selected challenge.');
  return { kind: 'review', result };
}

async function loadTodayQuiz(challengeId: string, signal?: AbortSignal): Promise<Session> {
  const quiz = await dailyQuizApi.today(signal);
  if (quiz.challenge_id !== challengeId) throw new Error('The active challenge has changed. Refresh to open it.');
  return quiz.status === 'submitted' ? loadQuizReview(quiz.id, challengeId, signal) : { kind: 'attempt', quiz };
}

export default function DailyQuizzes() {
  const { key } = useLocation();
  return <DailyQuizPage key={key} />;
}

function DailyQuizPage() {
  const [params, setParams] = useSearchParams();
  const topicReference = queryTopicReference(params);
  const selectedId = params.get('challenge');
  const linkedQuiz = params.get('quiz');
  const openToday = params.get('today') === '1';
  const [version, setVersion] = useState(0);
  const requestKey = JSON.stringify([selectedId, version]);
  const [remote, setRemote] = useState<DashboardRequest>();
  const dashboard = remote?.key === requestKey && 'data' in remote ? remote.data : null;
  const loadError = remote?.key === requestKey && 'error' in remote ? remote.error : '';
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [setup, setSetup] = useState(params.get('new') === '1');
  const [actionLabel, setActionLabel] = useState('');
  const [linkedPending, setLinkedPending] = useState(Boolean(linkedQuiz || openToday));
  const [actionError, setActionError] = useState('');
  const [expired, setExpired] = useState(false);
  const locked = useRef(false);
  const challenge = dashboard?.detail;
  const loadedChallenge = challenge?.id;
  const activeChallenge = dashboard?.active?.id;
  const busy = actionLabel || (linkedPending && loadedChallenge ? 'Loading linked quiz…' : '');

  useEffect(() => {
    if (expired) return;
    const controller = new AbortController();
    void dashboardApi.summary(controller.signal).then(value => { if (!controller.signal.aborted) setSummary(value); }).catch(() => { if (!controller.signal.aborted) setSummary(null); });
    return () => controller.abort();
  }, [version, expired]);

  useEffect(() => {
    if (!dashboard || dashboard.active || expired) return;
    const controller = new AbortController();
    void Promise.allSettled([coursesApi.list(20, 0, controller.signal), dashboardApi.performance(controller.signal)]).then(([courses, performance]) => {
      if (!controller.signal.aborted) setSuggestions(suggestedTopics(courses.status === "fulfilled" ? courses.value.map(course => course.subject) : [], performance.status === "fulfilled" ? performance.value.weak_subtopics.map(item => item.subtopic) : []));
    });
    return () => controller.abort();
  }, [dashboard, expired]);

  useEffect(() => {
    if (expired) return;
    const controller = new AbortController();
    void loadDashboard(selectedId, controller.signal).then(data => {
      if (!controller.signal.aborted) setRemote({ key: requestKey, data });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (hasApiStatus(error, 401)) setExpired(true);
      else setRemote({ key: requestKey, error: errorText(error) });
    });
    return () => controller.abort();
  }, [selectedId, requestKey, expired]);

  useEffect(() => {
    if (!loadedChallenge || !linkedPending || expired) return;
    const controller = new AbortController();
    const result = linkedQuiz ? loadQuizReview(linkedQuiz, loadedChallenge, controller.signal)
      : loadedChallenge === activeChallenge ? loadTodayQuiz(loadedChallenge, controller.signal)
        : Promise.reject(new Error('This challenge no longer has an available quiz today.'));
    void result.then(next => {
      if (!controller.signal.aborted) setSession(next);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (hasApiStatus(error, 401)) setExpired(true);
      else setActionError(errorText(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLinkedPending(false);
    });
    return () => controller.abort();
  }, [activeChallenge, expired, linkedPending, linkedQuiz, loadedChallenge]);

  function refresh() {
    setVersion(current => current + 1);
    window.dispatchEvent(new Event(notificationRefreshEvent));
  }

  function showChallenge(id?: string) {
    setSession(null);
    setSetup(false);
    setActionError('');
    const next = new URLSearchParams(id ? { challenge: id } : {});
    if (topicReference) {
      next.set('course', topicReference.courseId);
      next.set('topicId', topicReference.topicId);
    }
    setParams(next);
  }

  async function act(label: string, operation: () => Promise<void>) {
    if (locked.current || expired) return;
    locked.current = true;
    setActionLabel(label);
    setActionError('');
    try {
      await operation();
    } catch (error) {
      if (hasApiStatus(error, 401)) setExpired(true);
      else setActionError(errorText(error));
    } finally {
      locked.current = false;
      setActionLabel('');
    }
  }

  function review(id: string) {
    void act('Loading quiz results…', async () => setSession(await loadQuizReview(id, challenge?.id)));
  }

  function attemptToday() {
    if (!challenge) return;
    void act('Preparing today’s quiz…', async () => {
      try {
        setSession(await loadTodayQuiz(challenge.id));
      } catch (error) {
        if (hasApiStatus(error, 404) || hasApiStatus(error, 409)) refresh();
        throw error;
      }
    });
  }

  function submit(quiz: DailyQuiz, answers: AssessmentAnswer[]) {
    void act('Submitting daily quiz…', async () => {
      let result: DailyQuizResult;
      try {
        result = await dailyQuizApi.submit(quiz.id, answers);
      } catch (error) {
        if (!hasApiStatus(error, 409)) throw error;
        try {
          result = await dailyQuizApi.results(quiz.id);
        } catch (resultError) {
          if (!hasApiStatus(resultError, 404)) throw resultError;
          setSession(null);
          refresh();
          throw error;
        }
      }
      setSession({ kind: 'review', result });
      refresh();
    });
  }

  return (
    <div className="daily-practice mx-auto max-w-[1400px] p-4 sm:p-7 lg:p-10">
      <PracticeBanner summary={summary} active={dashboard?.active ?? null} selected={challenge ?? undefined} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {topicReference && <Link className={secondary} to={roadmapTopicLink(topicReference)}>Return to roadmap</Link>}
        {!expired && !session && dashboard && (
          <div className="flex flex-wrap gap-2">
            {dashboard.active && challenge?.id !== dashboard.active.id && (
              <button type="button" className={secondary} disabled={!!busy} onClick={() => showChallenge(dashboard.active?.id)}>Active challenge</button>
            )}
            {!dashboard.active && challenge && !setup && (
              <button type="button" className={primary} disabled={!!busy} onClick={() => {
                setSetup(true);
                setActionError('');
              }}>New topic</button>
            )}
            <button type="button" className={secondary} disabled={!!busy} onClick={refresh}>Refresh</button>
          </div>
        )}
      </div>
      {expired ? (
        <section className={panel}>
          <p role="alert" className="mb-4">Your session has expired. Sign in to access your daily quizzes.</p>
          <Link className={primary} to="/login">Sign in</Link>
        </section>
      ) : (
        <>
          {actionError && <p role="alert" className="mb-4 rounded-lg border border-error/30 bg-error-container p-3 text-error">{actionError}</p>}
          {busy && <LoadingState variant="panel">{busy}</LoadingState>}
          {dashboard && !session && <PracticeMetrics summary={summary} challenge={challenge ?? undefined} />}
          <div className="practice-content">
            <div className="min-w-0 space-y-6">
              {session?.kind === 'attempt' ? (
                <DailyQuizAttempt key={session.quiz.id} quiz={session.quiz} busy={!!busy}
                  onBack={() => { setSession(null); setActionError(''); }}
                  onSubmit={answers => submit(session.quiz, answers)} />
              ) : session?.kind === 'review' ? (
                <DailyQuizReview key={session.result.id} result={session.result} challenge={challenge ?? undefined} onBack={() => setSession(null)} />
              ) : loadError ? (
                <section className={panel}>
                  <p role="alert" className="mb-3 text-error">{loadError}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={secondary} onClick={refresh}>Retry</button>
                    {selectedId && <button type="button" className={secondary} onClick={() => showChallenge()}>Back to challenges</button>}
                  </div>
                </section>
              ) : !dashboard ? (
                <Skeleton label="Loading daily challenges" cards={3} />
              ) : !challenge || (setup && !dashboard.active) ? (
                <ChallengeSetup suggestions={suggestedTopics(suggestions, dashboard.history.map(item => item.topic), ["Python programming", "Linear algebra", "Data science", "Academic writing"])} busy={!!busy} onCreate={payload => void act('Creating challenge…', async () => {
                  const created = await dailyQuizApi.create(payload);
                  window.dispatchEvent(new Event(notificationRefreshEvent));
                  showChallenge(created.id);
                })} />
              ) : (
                <ChallengeDashboard key={challenge.id} challenge={challenge} busy={!!busy}
                  hasOtherActive={!!dashboard.active && dashboard.active.id !== challenge.id}
                  onToday={attemptToday} onReview={review}
                  onExtend={duration => void act('Extending challenge…', async () => {
                    await dailyQuizApi.extend(challenge.id, duration);
                    refresh();
                  })}
                  onCancel={() => {
                    if (!window.confirm('Cancel this challenge? Your quiz history will be kept.')) return;
                    void act('Cancelling challenge…', async () => {
                      await dailyQuizApi.cancel(challenge.id);
                      refresh();
                    });
                  }} />
              )}
            </div>
            {dashboard && !session && (
              <PracticeHistory history={dashboard.history} selected={challenge?.id} busy={!!busy} hasMore={dashboard.hasMore} onSelect={showChallenge} onMore={() => void act('Loading older challenges…', async () => {
                    const items = await dailyQuizApi.challenges(historyPageSize + 1, dashboard.history.length);
                    setRemote(current => current?.key === requestKey && 'data' in current ? {
                      ...current,
                      data: { ...current.data, history: [...current.data.history, ...items.slice(0, historyPageSize)], hasMore: items.length > historyPageSize },
                    } : current);
                  })} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
