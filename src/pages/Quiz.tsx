import { LoadingState } from '../components/ui/LoadingState';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AssessmentResults } from '../components/assessment/AssessmentResults';
import { AssessmentBanner, AssessmentConfiguration, AssessmentHistory, AssessmentInsights, AssessmentStatistics, DifficultyLabel } from '../components/assessment/AssessmentCentre';
import { assessmentPanel as panel, assessmentPrimary as primary, assessmentSecondary as secondary } from '../components/assessment/styles';
import { Bookmark, Check, ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { dashboardApi } from '../services/dashboardApi';
import '../components/assessment/assessment.css';
import { queryTopicReference, roadmapTopicLink } from '../components/learning/topicLinks';
import { api, coursesApi } from '../services/api';
import { isWorkflowId, plannerLink } from '../services/plannerLinks';
import { assessmentDifficulties, assessmentQuestionCounts, optionLabels } from '../types/assessment';
import type {
  Assessment, AssessmentDifficulty, AssessmentQuestionCount, AssessmentResult, AssessmentSummary, GenerateAssessmentRequest, OptionIndex,
} from '../types/assessment';

async function loadAllHistory(signal: AbortSignal) {
  const records = new Map<string, AssessmentSummary>();
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const page = await api.listAssessments(limit, offset, signal);
    signal.throwIfAborted();
    page.forEach(item => records.set(item.id, item));
    if (page.length < limit) break;
  }
  return [...records.values()];
}

const initialCourses = (signal: AbortSignal) => coursesApi.list(20, 0, signal);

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
  const topicReference = queryTopicReference(params);
  const requestedDifficulty = params.get('difficulty');
  const requestedCount = Number(params.get('count'));
  const practiceDifficulty = assessmentDifficulties.find(level => level === requestedDifficulty) ?? 'medium';
  const practiceCount = assessmentQuestionCounts.find(count => count === requestedCount) ?? 5;
  return <QuizPage key={JSON.stringify([assessmentId, practiceTopic, practiceDifficulty, practiceCount])} assessmentId={assessmentId} practiceTopic={practiceTopic} practiceDifficulty={practiceDifficulty} practiceCount={practiceCount}
    workflowId={assessmentId && isWorkflowId(workflowId) ? workflowId : null}
    roadmapReturn={assessmentId && topicReference ? roadmapTopicLink(topicReference) : null}
    tutorLink={assessmentId && topicReference ? `/tutor?${new URLSearchParams({ course: topicReference.courseId, topicId: topicReference.topicId })}` : '/tutor'}
    onNewAssessment={assessmentId ? () => setParams({}) : undefined}
    onRetakeLinked={item => setParams({ topic: item.topic, difficulty: item.difficulty, count: String(item.question_count) })} />;
}

function QuizPage({ assessmentId, practiceTopic, practiceDifficulty, practiceCount, workflowId, onNewAssessment, onRetakeLinked, roadmapReturn, tutorLink }: {
  assessmentId: string | null; practiceTopic: string; practiceDifficulty: AssessmentDifficulty; practiceCount: AssessmentQuestionCount; workflowId: string | null; onNewAssessment?: () => void;
  roadmapReturn: string | null; tutorLink: string; onRetakeLinked: (item: GenerateAssessmentRequest) => void;
}) {
  const [view, setView] = useState<View>({ kind: 'setup' });
  const [topic, setTopic] = useState(practiceTopic);
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>(practiceDifficulty);
  const [questionCount, setQuestionCount] = useState<AssessmentQuestionCount>(practiceCount);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Answers>>({});
  const [busy, setBusy] = useState<Action | null>(assessmentId ? 'open' : null);
  const requestInFlight = useRef(Boolean(assessmentId));
  const [actionError, setActionError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [history, setHistory] = useState<AssessmentSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0);
  const contentHeading = useRef<HTMLHeadingElement>(null);
  const [reviewMarks, setReviewMarks] = useState<Record<string, string[]>>({});
  const [confirming, setConfirming] = useState(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const { resource: performanceResource, retry: retryPerformance } = useDashboardResource(dashboardApi.performance);
  const { resource: courseResource } = useDashboardResource(initialCourses);
  const performance = performanceResource.status === 'ready' ? performanceResource.data : null;
  const suggestions = [
    ...(performance?.weak_subtopics.slice(0, 3).map(item => ({ topic: item.subtopic, source: 'Revision' })) ?? []),
    ...(courseResource.status === 'ready' ? courseResource.data.filter(course => course.status === 'active').slice(0, 2).map(course => ({ topic: course.subject, source: 'Course' })) : []),
    ...history.slice(0, 10).map(item => ({ topic: item.topic, source: 'Previous assessment' })),
  ].filter((item, index, all) => item.topic.trim() && item.topic.length <= 300 && all.findIndex(other => other.topic.trim().toLowerCase() === item.topic.trim().toLowerCase()) === index).slice(0, 7);

  const assessment = view.kind === 'questions' ? view.assessment : null;
  const question = assessment?.questions[questionIndex];
  const answers = assessment ? drafts[assessment.id] : undefined;
  const answered = assessment?.questions.filter(item => answers?.[item.id] !== undefined).length ?? 0;
  const unanswered = assessment ? assessment.questions.length - answered : 0;
  const selectedOption = question ? answers?.[question.id] : undefined;
  const marked = assessment ? reviewMarks[assessment.id] ?? [] : [];

  useEffect(() => {
    const dialog = confirmation.current;
    if (confirming && dialog && !dialog.open) dialog.showModal();
  }, [confirming]);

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
    loadAllHistory(controller.signal)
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
  }, [historyVersion, sessionExpired]);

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

  function loadHistory() {
    setHistoryLoading(true);
    setHistoryError('');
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
      loadHistory();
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
        loadHistory();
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
    setConfirming(false);
    confirmation.current?.close();

    void runAction('submit', async () => {
      let result: AssessmentResult;
      try {
        result = await api.submitAssessment(assessment.id, submittedAnswers);
      } catch (error) {
        if (!hasStatus(error, 409)) throw error;
        result = await api.getAssessmentResults(assessment.id);
      }
      setView({ kind: 'results', result });
      loadHistory();
      retryPerformance();
    });
  }

  function retake(item: GenerateAssessmentRequest) {
    if (requestInFlight.current) return;
    if (assessmentId) {
      onRetakeLinked(item);
      return;
    }
    setTopic(item.topic);
    setDifficulty(item.difficulty);
    setQuestionCount(item.question_count);
    setActionError('');
    setView({ kind: 'setup' });
    requestAnimationFrame(() => document.getElementById('assessment-topic')?.focus());
  }

  function toggleMark() {
    if (!assessment || !question) return;
    setReviewMarks(current => {
      const items = current[assessment.id] ?? [];
      return { ...current, [assessment.id]: items.includes(question.id) ? items.filter(id => id !== question.id) : [...items, question.id] };
    });
  }

  return (
    <div className="assessment-centre mx-auto max-w-[1480px] space-y-7 p-4 sm:p-7 lg:p-10">
      {view.kind === 'setup' && !assessmentId && !sessionExpired ? <AssessmentBanner /> : <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">AI Assessment</h1>{assessment && <p className="mt-2 flex flex-wrap items-center gap-2 text-text-secondary wrap-break-word">{assessment.topic}<DifficultyLabel difficulty={assessment.difficulty} /></p>}</div>
        <div className="flex flex-wrap gap-2">
          {workflowId && !sessionExpired && <Link className={view.kind === 'results' ? primary : secondary} to={plannerLink(workflowId)}>Return to learning plan</Link>}
          {roadmapReturn && !sessionExpired && <Link className={secondary} to={roadmapReturn}>Return to roadmap</Link>}
          {(view.kind !== 'setup' || (assessmentId && !busy)) && !sessionExpired && <button className={secondary} disabled={busy !== null} onClick={() => { if (onNewAssessment) { onNewAssessment(); return; } setActionError(''); setView({ kind: 'setup' }); }}>New Assessment</button>}
        </div>
      </header>}
      {sessionExpired ? <section className={panel}><p role="alert" className="mb-4">Your session has expired. Sign in to access your assessments.</p><Link className={primary} to="/login">Sign in</Link></section> : <>
        {actionError && <p role="alert" className="rounded-xl border border-error-clr/30 bg-error-container p-4 text-error-clr">{actionError}</p>}
        {busy && <div className="assessment-loading"><LoadingState variant="panel">{busy === 'generate' ? 'Generating your assessment · preparing questions for your chosen topic and difficulty' : busy === 'submit' ? 'Submitting your answers for grading' : 'Opening your saved assessment'}</LoadingState></div>}
        {view.kind === 'setup' && !assessmentId && <>
          <AssessmentStatistics history={history} loading={historyLoading} error={historyError} />
          <div className="assessment-setup-grid"><AssessmentConfiguration topic={topic} difficulty={difficulty} count={questionCount} onTopic={setTopic} onDifficulty={setDifficulty} onCount={setQuestionCount} suggestions={suggestions} busy={busy !== null} onSubmit={generate} />
            <AssessmentInsights history={history} loading={historyLoading} error={historyError} performance={performance} performanceLoading={performanceResource.status === 'loading'} performanceError={performanceResource.status === 'error'} retryPerformance={retryPerformance} onTopic={value => { setTopic(value); document.getElementById('assessment-topic')?.focus(); }} />
          </div>
        </>}
        {assessment && question && <div className="assessment-attempt-grid">
          <div className="min-w-0 space-y-5">
            <section className={panel} aria-label="Assessment progress"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-headline-sm text-xl font-bold">Question {questionIndex + 1} of {assessment.questions.length}</h2><span className="text-sm text-text-secondary">{answered} answered · {unanswered} remaining</span></div><div role="progressbar" aria-label="Questions answered" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={assessment.questions.length} className="assessment-progress"><div style={{ width: `${100 * answered / assessment.questions.length}%` }} /></div></section>
            <section className={`${panel} assessment-question-panel`}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-semibold text-text-secondary wrap-break-word">{question.subtopic}</span><button type="button" className="assessment-review-button" aria-pressed={marked.includes(question.id)} disabled={busy !== null} onClick={toggleMark}><Bookmark size={17} fill={marked.includes(question.id) ? 'currentColor' : 'none'} aria-hidden="true" />{marked.includes(question.id) ? 'Marked for review' : 'Mark for review'}</button></div>
              <h2 ref={contentHeading} tabIndex={-1} id="assessment-question" className="assessment-question-title whitespace-pre-wrap wrap-break-word">{question.question_text}</h2>
              <fieldset aria-labelledby="assessment-question" disabled={busy !== null} className="mt-6 space-y-3">{question.options.map((option, index) => <label key={index} className="assessment-answer" data-selected={selectedOption === index}><input className="sr-only" type="radio" name={question.id} checked={selectedOption === index} onChange={() => selectAnswer(index as OptionIndex)} /><span aria-hidden="true" className="assessment-answer-letter">{optionLabels[index]}</span><span className="min-w-0 flex-1 whitespace-pre-wrap wrap-break-word">{option}</span><span className="assessment-radio" aria-hidden="true">{selectedOption === index && <Check size={15} />}</span></label>)}</fieldset>
              <button type="button" disabled={busy !== null || selectedOption === undefined} onClick={() => selectAnswer(undefined)} className="mt-5 text-sm font-semibold text-text-secondary hover:underline disabled:opacity-50">Clear selection</button>
            </section>
            <nav aria-label="Question navigation" className="flex flex-wrap justify-between gap-3"><button className={secondary} disabled={busy !== null || questionIndex === 0} onClick={() => setQuestionIndex(questionIndex - 1)}><ChevronLeft size={19} aria-hidden="true" /> Previous</button><button className={primary} disabled={busy !== null || questionIndex + 1 === assessment.questions.length} onClick={() => setQuestionIndex(questionIndex + 1)}>Next Question <ChevronRight size={19} aria-hidden="true" /></button></nav>
          </div>
          <aside className={`${panel} assessment-question-overview`}><h2 className="font-headline-sm text-xl font-bold">Question overview</h2><p className="mt-2 text-sm text-text-secondary">Jump to any question, or return to a marked answer.</p><div className="assessment-palette mt-5">{assessment.questions.map((item, index) => { const isAnswered = answers?.[item.id] !== undefined; const isMarked = marked.includes(item.id); return <button key={item.id} onClick={() => setQuestionIndex(index)} disabled={busy !== null} aria-current={questionIndex === index ? 'step' : undefined} aria-label={`Question ${index + 1}, ${isAnswered ? 'answered' : 'unanswered'}${isMarked ? ', marked for review' : ''}`} data-current={questionIndex === index} data-answered={isAnswered} className="assessment-question-number">{index + 1}{isMarked && <Bookmark className="assessment-palette-mark" size={13} fill="currentColor" aria-hidden="true" />}</button>; })}</div>
            <div className="mt-5 space-y-2 text-sm text-text-secondary"><p><span className="assessment-legend answered" />{answered} answered</p><p><span className="assessment-legend" />{unanswered} unanswered</p><p><Bookmark size={15} className="mr-2 inline text-copper" aria-hidden="true" />{marked.length} marked for review</p></div><div className="mt-6 border-t border-border-subtle pt-5"><p className="mb-3 text-sm text-text-secondary">{unanswered ? 'Answer every question to submit.' : 'All questions answered. You can review or submit now.'}</p><button className={`${primary} w-full`} disabled={busy !== null || unanswered > 0} onClick={() => setConfirming(true)}>Submit Assessment</button></div>
          </aside>
        </div>}
        {view.kind === 'results' && <AssessmentResults key={view.result.id} result={view.result} headingRef={contentHeading} onRetake={() => retake(view.result)} tutorLink={view.result.id === assessmentId ? tutorLink : '/tutor'} />}
        <AssessmentHistory history={history} loading={historyLoading} error={historyError} busy={busy !== null} onRetry={loadHistory} onOpen={openHistory} onRetake={retake} />
      </>}
      {confirming && <dialog ref={confirmation} className="assessment-confirm-dialog" aria-labelledby="assessment-confirm-title" onCancel={() => setConfirming(false)} onClose={() => setConfirming(false)}><div className="assessment-tone assessment-icon" data-tone="sage"><ClipboardCheck size={25} aria-hidden="true" /></div><h2 id="assessment-confirm-title" className="mt-4 text-2xl font-bold">Submit your assessment?</h2><p className="mt-2 text-text-secondary">You have answered all {answered} questions. Your answers will be final after submission.</p>{marked.length > 0 && <p className="mt-4 rounded-lg bg-surface-subtle p-3 text-sm">{marked.length} marked for review. You can return to these questions before submitting.</p>}<div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" autoFocus className={secondary} onClick={() => { confirmation.current?.close(); setConfirming(false); }}>Continue reviewing</button><button type="button" className={primary} onClick={submit}>Confirm submission</button></div></dialog>}
    </div>
  );
}
