import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AssessmentResults } from '../components/assessment/AssessmentResults';
import { api } from '../services/api';
import { isWorkflowId, plannerLink } from '../services/plannerLinks';
import { assessmentDifficulties, assessmentQuestionCounts, optionLabels } from '../types/assessment';
import type {
  Assessment, AssessmentDifficulty, AssessmentQuestionCount, AssessmentResult, AssessmentSummary, OptionIndex,
} from '../types/assessment';

const panel = 'bg-surface-card border border-border-subtle rounded-xl p-5 sm:p-6 shadow-sm';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-label-md font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const primary = `${button} bg-primary-navy text-white hover:bg-primary-navy/90`;
const secondary = `${button} bg-surface-card border border-border-subtle text-text-primary hover:bg-surface-subtle`;
const field = 'mt-2 block w-full rounded-lg border border-input-border bg-page-bg px-3 py-2.5 text-text-primary focus:border-input-focus focus:outline-none focus:ring-1 focus:ring-input-focus';
const historyPageSize = 10;

type View = { kind: 'setup' } | { kind: 'questions'; assessment: Assessment } | { kind: 'results'; result: AssessmentResult };
type Answers = Partial<Record<string, OptionIndex>>;
type Action = 'generate' | 'submit' | 'open';

function hasStatus(error: unknown, status: number) {
  return error instanceof Error && 'status' in error && error.status === status;
}

export function Quiz() {
  const [params, setParams] = useSearchParams();
  const assessmentId = params.get('assessment');
  const workflowId = params.get('workflow');
  const practiceTopic = params.get('topic')?.slice(0, 300) ?? '';
  return <QuizPage key={JSON.stringify([assessmentId, practiceTopic])} assessmentId={assessmentId} practiceTopic={practiceTopic}
    workflowId={assessmentId && isWorkflowId(workflowId) ? workflowId : null}
    onNewAssessment={assessmentId ? () => setParams({}) : undefined} />;
}

function QuizPage({ assessmentId, practiceTopic, workflowId, onNewAssessment }: {
  assessmentId: string | null; practiceTopic: string; workflowId: string | null; onNewAssessment?: () => void;
}) {
  const [view, setView] = useState<View>({ kind: 'setup' });
  const [topic, setTopic] = useState(practiceTopic);
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('medium');
  const [questionCount, setQuestionCount] = useState<AssessmentQuestionCount>(5);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Answers>>({});
  const [busy, setBusy] = useState<Action | null>(assessmentId ? 'open' : null);
  const requestInFlight = useRef(Boolean(assessmentId));
  const [actionError, setActionError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [history, setHistory] = useState<AssessmentSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const contentHeading = useRef<HTMLHeadingElement>(null);

  const assessment = view.kind === 'questions' ? view.assessment : null;
  const question = assessment?.questions[questionIndex];
  const answers = assessment ? drafts[assessment.id] : undefined;
  const answered = assessment?.questions.filter(item => answers?.[item.id] !== undefined).length ?? 0;
  const unanswered = assessment ? assessment.questions.length - answered : 0;
  const selectedOption = question ? answers?.[question.id] : undefined;

  useEffect(() => {
    if (!assessmentId) return;
    const controller = new AbortController();
    void api.getAssessment(assessmentId, controller.signal).then(async stored => {
      const next: View = stored.status === 'pending'
        ? { kind: 'questions', assessment: stored }
        : { kind: 'results', result: await api.getAssessmentResults(assessmentId, controller.signal) };
      if (!controller.signal.aborted) setView(next);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (hasStatus(error, 401)) setSessionExpired(true);
      else setActionError(hasStatus(error, 404) ? 'This assessment is unavailable.' : 'Could not load this assessment.');
    }).finally(() => {
      if (controller.signal.aborted) return;
      requestInFlight.current = false;
      setBusy(null);
    });
    return () => controller.abort();
  }, [assessmentId]);

  useEffect(() => {
    if (sessionExpired) return;
    const controller = new AbortController();
    api.listAssessments(historyPageSize + 1, historyPage * historyPageSize, controller.signal)
      .then(items => {
        if (!controller.signal.aborted) setHistory(items);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (hasStatus(error, 401)) setSessionExpired(true);
        else setHistoryError('Could not load assessment history. Please try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [historyPage, historyVersion, sessionExpired]);

  useEffect(() => {
    if (view.kind !== 'setup') contentHeading.current?.focus();
  }, [view, questionIndex]);

  async function runAction(action: Action, operation: () => Promise<void>) {
    if (requestInFlight.current || sessionExpired) return;
    requestInFlight.current = true;
    setBusy(action);
    setActionError('');
    try {
      await operation();
    } catch (error) {
      if (hasStatus(error, 401)) setSessionExpired(true);
      else if (hasStatus(error, 404)) setActionError('This assessment or its results are unavailable.');
      else if (error instanceof TypeError) setActionError('Could not reach the server. Check your connection and try again.');
      else setActionError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      requestInFlight.current = false;
      setBusy(null);
    }
  }

  function loadHistory(page: number) {
    setHistoryLoading(true);
    setHistoryError('');
    setHistoryPage(page);
    setHistoryVersion(version => version + 1);
  }

  function showQuestions(nextAssessment: Assessment) {
    setQuestionIndex(0);
    setView({ kind: 'questions', assessment: nextAssessment });
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!topic.trim()) return;
    void runAction('generate', async () => {
      const generated = await api.generateAssessment({ topic: topic.trim(), difficulty, question_count: questionCount });
      showQuestions(generated);
      loadHistory(0);
    });
  }

  function openHistory(item: AssessmentSummary) {
    void runAction('open', async () => {
      if (item.status === 'pending') {
        const stored = await api.getAssessment(item.id);
        if (stored.status === 'pending') {
          showQuestions(stored);
          return;
        }
        loadHistory(0);
      }
      setView({ kind: 'results', result: await api.getAssessmentResults(item.id) });
    });
  }

  function selectAnswer(option: OptionIndex | undefined) {
    if (!assessment || !question || requestInFlight.current) return;
    setDrafts(current => ({
      ...current,
      [assessment.id]: { ...current[assessment.id], [question.id]: option },
    }));
  }

  function submit() {
    if (!assessment || requestInFlight.current) return;
    const submittedAnswers = assessment.questions.flatMap(item => {
      const option = answers?.[item.id];
      return option === undefined ? [] : [{ question_id: item.id, selected_option: option }];
    });
    if (submittedAnswers.length !== assessment.questions.length) return;
    if (!window.confirm('Submit this assessment for grading? Your answers will be final.')) return;

    void runAction('submit', async () => {
      let result: AssessmentResult;
      try {
        result = await api.submitAssessment(assessment.id, submittedAnswers);
      } catch (error) {
        if (!hasStatus(error, 409)) throw error;
        result = await api.getAssessmentResults(assessment.id);
      }
      setView({ kind: 'results', result });
      loadHistory(0);
    });
  }

  return (
    <div className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-headline-xl text-3xl sm:text-4xl text-text-primary font-bold tracking-tight">AI Assessment</h1>
          {assessment && !sessionExpired && <p className="mt-2 text-text-secondary wrap-break-word">{assessment.topic} · <span className="capitalize">{assessment.difficulty}</span></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {workflowId && !sessionExpired && <Link className={view.kind === 'results' ? primary : secondary} to={plannerLink(workflowId)}>Return to learning plan</Link>}
          {(view.kind !== 'setup' || (assessmentId && !busy)) && !sessionExpired && (
            <button className={secondary} disabled={busy !== null} onClick={() => {
              if (onNewAssessment) {
                onNewAssessment();
                return;
              }
              setActionError('');
              setView({ kind: 'setup' });
            }}>New Assessment</button>
          )}
        </div>
      </header>

      {sessionExpired ? (
        <section className={panel}>
          <p role="alert" className="mb-4 text-text-primary">Your session has expired. Sign in to access your assessments.</p>
          <Link className={primary} to="/login">Sign in</Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="min-w-0 space-y-5 xl:col-span-2">
            {actionError && <p role="alert" className="rounded-lg border border-error/30 bg-error-container p-3 text-error">{actionError}</p>}
            {busy && <p role="status" className="text-sm text-text-secondary">
              {busy === 'generate' ? 'Generating questions…' : busy === 'submit' ? 'Submitting assessment…' : 'Loading assessment…'}
            </p>}
            {view.kind === 'setup' && !assessmentId && (
              <form onSubmit={generate} className={`${panel} border-l-4 border-l-primary-navy`}>
                <h2 className="font-headline-lg text-2xl font-bold mb-5">Configure assessment</h2>
                <fieldset disabled={busy !== null} className="space-y-5">
                  <label className="block font-label-md font-semibold">
                    Educational topic
                    <input className={field} value={topic} onChange={event => setTopic(event.target.value)}
                      placeholder="e.g. Photosynthesis" maxLength={300} required />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="font-label-md font-semibold">
                      Difficulty
                      <select className={field} value={difficulty} onChange={event => setDifficulty(event.target.value as AssessmentDifficulty)}>
                        {assessmentDifficulties.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
                      </select>
                    </label>
                    <label className="font-label-md font-semibold">
                      Question count
                      <select className={field} value={questionCount} onChange={event => setQuestionCount(Number(event.target.value) as AssessmentQuestionCount)}>
                        {assessmentQuestionCounts.map(count => <option key={count} value={count}>{count}</option>)}
                      </select>
                    </label>
                  </div>
                  <button type="submit" className={primary} disabled={!topic.trim()}>
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">quiz</span>
                    Generate Assessment
                  </button>
                </fieldset>
              </form>
            )}

            {assessment && question && (
              <>
                <section className={panel} aria-label="Assessment progress">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-headline-sm text-lg font-bold">Question {questionIndex + 1} of {assessment.questions.length}</p>
                    <p className="text-sm text-text-secondary">{answered} answered</p>
                  </div>
                  <div role="progressbar" aria-label="Questions answered" aria-valuenow={answered} aria-valuemin={0}
                    aria-valuemax={assessment.questions.length} className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                    <div className="h-full bg-copper" style={{ width: `${100 * answered / assessment.questions.length}%` }} />
                  </div>
                </section>

                <section className={`${panel} border-l-4 border-l-primary-navy`}>
                  <p className="mb-2 font-label-sm text-sm text-text-secondary">{question.subtopic}</p>
                  <h2 ref={contentHeading} tabIndex={-1} id="assessment-question" className="mb-6 font-headline-lg text-2xl font-bold leading-tight whitespace-pre-wrap wrap-break-word">
                    {question.question_text}
                  </h2>
                  <fieldset aria-labelledby="assessment-question" disabled={busy !== null} className="space-y-3">
                    {question.options.map((option, index) => (
                      <label key={index} className={`flex items-center gap-3 rounded-xl border-2 p-4 sm:p-5 cursor-pointer focus-within:ring-2 focus-within:ring-input-focus ${selectedOption === index ? 'border-copper bg-copper/5' : 'border-border-subtle hover:border-input-focus'}`}>
                        <input className="sr-only" type="radio" name={question.id} checked={selectedOption === index}
                          onChange={() => selectAnswer(index as OptionIndex)} />
                        <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded font-bold ${selectedOption === index ? 'bg-copper text-page-bg' : 'bg-surface-subtle text-text-secondary'}`}>
                          {optionLabels[index]}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-wrap wrap-break-word">{option}</span>
                        {selectedOption === index && <span aria-hidden="true" className="material-symbols-outlined text-copper">check_circle</span>}
                      </label>
                    ))}
                  </fieldset>
                  <button disabled={busy !== null || selectedOption === undefined} onClick={() => selectAnswer(undefined)}
                    className="mt-5 font-label-md text-sm text-text-secondary hover:text-text-primary disabled:opacity-50">
                    Clear selection
                  </button>
                </section>

                <nav aria-label="Question navigation" className="flex flex-wrap justify-between gap-3">
                  <button className={secondary} disabled={busy !== null || questionIndex === 0} onClick={() => setQuestionIndex(questionIndex - 1)}>
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_back</span> Previous
                  </button>
                  <button className={primary} disabled={busy !== null || questionIndex + 1 === assessment.questions.length}
                    onClick={() => setQuestionIndex(questionIndex + 1)}>
                    Next Question <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>
                </nav>
              </>
            )}
            {view.kind === 'results' && <AssessmentResults result={view.result} headingRef={contentHeading} />}
          </div>

          <aside className="min-w-0 space-y-5">
            {assessment && (
              <section className={panel}>
                <h2 className="mb-3 font-headline-sm text-lg font-bold">Question overview</h2>
                <div className="mb-4 flex flex-wrap gap-2">
                  {assessment.questions.map((item, index) => {
                    const isAnswered = answers?.[item.id] !== undefined;
                    return (
                      <button key={item.id} onClick={() => setQuestionIndex(index)} disabled={busy !== null}
                        aria-current={questionIndex === index ? 'step' : undefined}
                        aria-label={`Question ${index + 1}, ${isAnswered ? 'answered' : 'unanswered'}`}
                        className={`relative size-10 rounded-lg border font-label-md font-bold disabled:opacity-50 ${questionIndex === index ? 'border-primary-navy bg-primary-navy text-white' : 'border-border-subtle hover:bg-surface-subtle'}`}>
                        {index + 1}
                        {isAnswered && <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-copper" />}
                      </button>
                    );
                  })}
                </div>
                {unanswered > 0 && <p className="mb-3 text-sm text-text-secondary">{unanswered} unanswered. Answer every question to submit.</p>}
                <button className={`${primary} w-full`} disabled={busy !== null || unanswered > 0} onClick={submit}>
                  Submit Assessment
                </button>
              </section>
            )}
            <section className={panel} aria-busy={historyLoading}>
              <h2 className="mb-3 font-headline-sm text-lg font-bold">Assessment history</h2>
              {historyLoading ? <p role="status" className="text-sm text-text-secondary">Loading history…</p> : historyError ? (
                <div>
                  <p role="alert" className="mb-3 text-sm text-error">{historyError}</p>
                  <button className={secondary} onClick={() => loadHistory(historyPage)}>Retry</button>
                </div>
              ) : history.length === 0 ? (
                <p className="text-sm text-text-secondary">{historyPage === 0 ? 'Your assessments will appear here.' : 'No assessments on this page.'}</p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {history.slice(0, historyPageSize).map(item => (
                    <li key={item.id} className="py-3">
                      <p className="font-semibold wrap-break-word">{item.topic}</p>
                      <p className="mt-1 text-sm text-text-secondary">
                        <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time>
                        {' · '}<span className="capitalize">{item.difficulty}</span>
                        {' · '}{item.question_count} questions
                        {' · '}{item.status === 'submitted' ? `${item.accuracy}%` : 'In progress'}
                      </p>
                      <button className="mt-2 text-sm font-semibold text-copper hover:text-copper-hover disabled:opacity-50"
                        disabled={busy !== null} aria-label={`${item.status === 'submitted' ? 'View results for' : 'Continue'} ${item.topic}`}
                        onClick={() => openHistory(item)}>
                        {item.status === 'submitted' ? 'View results' : 'Continue assessment'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!historyLoading && !historyError && (historyPage > 0 || history.length > historyPageSize) && (
                <nav aria-label="History pages" className="mt-3 flex flex-wrap gap-2">
                  <button className={secondary} disabled={historyPage === 0} onClick={() => loadHistory(historyPage - 1)}>Newer</button>
                  <button className={secondary} disabled={history.length <= historyPageSize} onClick={() => loadHistory(historyPage + 1)}>Older</button>
                </nav>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
