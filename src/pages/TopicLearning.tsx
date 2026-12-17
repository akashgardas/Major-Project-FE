import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AssessmentOptions } from '../components/assessment/AssessmentOptions';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { ChallengeSetup } from '../components/dailyQuiz/ChallengeSetup';
import { input, panel, primary, secondary } from '../components/dailyQuiz/styles';
import { topicStatuses } from '../components/learning/courseView';
import { learningTopicLink, roadmapTopicLink, topicModuleLink, topicReference } from '../components/learning/topicLinks';
import type { TopicAction, TopicReference } from '../components/learning/topicLinks';
import { useCourseAction } from '../components/learning/useCourseRequest';
import { useStudent } from '../contexts/authContext';
import { coursesApi } from '../services/api';
import { createCourseAttempt } from '../services/courseCreation';
import type { TopicAssessmentRequest, TopicChallengeRequest } from '../services/courseApi';
import { notificationRefreshEvent } from '../services/dailyQuizApi';
import type { AssessmentDifficulty, AssessmentQuestionCount } from '../types/assessment';
import type { TopicStatus } from '../types/course';
import type { SavedLesson, TopicLearning } from '../types/topicLearning';

const masteryLabels = { insufficient_evidence: 'Insufficient evidence', developing: 'Developing', mastered: 'Mastered' };

function LessonList({ title, items }: { title: string; items: string[] }) {
  return <section className="space-y-2">
    <h3 className="text-lg font-bold">{title}</h3>
    <ul className="list-disc space-y-1 pl-5">{items.map((value, index) => <li className="wrap-break-word" key={index}>{value}</li>)}</ul>
  </section>;
}

function LessonArticle({ lesson }: { lesson: SavedLesson }) {
  return <article className={`${panel} space-y-6 leading-relaxed`}>
    <h2 className="text-2xl font-bold">Topic lesson</h2>
    <LessonList title="Learning objectives" items={lesson.learning_objectives} />
    <section className="space-y-2">
      <h3 className="text-lg font-bold">Concept explanation</h3>
      {lesson.explanation.map((paragraph, index) => <p key={index} className="whitespace-pre-line wrap-break-word">{paragraph}</p>)}
    </section>
    <section className="space-y-3">
      <h3 className="text-lg font-bold">Practical examples</h3>
      {lesson.practical_examples.map((example, index) => <div className="wrap-break-word" key={index}>
        <h4 className="font-semibold">{example.title}</h4><p>{example.explanation}</p>
      </div>)}
    </section>
    {!!lesson.code_examples.length && <section className="space-y-3">
      <h3 className="text-lg font-bold">Code examples</h3>
      {lesson.code_examples.map((example, index) => <div className="min-w-0" key={index}>
        <h4 className="wrap-break-word font-semibold">{example.title} · {example.language}</h4>
        <p className="wrap-break-word">{example.explanation}</p>
        <pre className="mt-2 whitespace-pre-wrap wrap-break-word rounded-lg bg-surface-subtle p-4 text-sm"><code>{example.code}</code></pre>
      </div>)}
    </section>}
    <LessonList title="Important concepts" items={lesson.important_concepts} />
    <LessonList title="Common mistakes" items={lesson.common_mistakes} />
    <section><h3 className="text-lg font-bold">Summary</h3><p className="wrap-break-word">{lesson.summary}</p></section>
    <LessonList title="Revision points" items={lesson.revision_points} />
  </article>;
}

function Assessments({ data, target, archived, busy, onCreate }: {
  data: TopicLearning; target: TopicReference; archived: boolean; busy: boolean;
  onCreate: (payload: TopicAssessmentRequest) => void;
}) {
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('medium');
  const [count, setCount] = useState<AssessmentQuestionCount>(10);
  const [confirmed, setConfirmed] = useState(false);
  return <div className="space-y-4">
    {!archived && <form className={panel} onSubmit={event => {
      event.preventDefault();
      if (confirmed) onCreate({ difficulty, question_count: count, confirmed: true });
    }}>
      <h2 className="mb-4 text-xl font-bold">Configure topic assessment</h2>
      <fieldset disabled={busy} className="space-y-4">
        <AssessmentOptions difficulty={difficulty} count={count} onDifficulty={setDifficulty} onCount={setCount} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} required className="mt-1 accent-copper" />
          I confirm that I want to generate an assessment for this topic.
        </label>
        <button className={primary} type="submit" disabled={!confirmed || busy}>Generate topic assessment</button>
      </fieldset>
    </form>}
    <section className={panel}>
      <h2 className="mb-3 text-xl font-bold">Topic assessment history</h2>
      {!data.assessments.length && <p className="text-sm text-text-secondary">No assessments have been generated for this topic.</p>}
      <ul className="divide-y divide-border-subtle">
        {data.assessments.map(assessment => <li key={assessment.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="text-sm">
            <span className="capitalize">{assessment.difficulty}</span> · {assessment.question_count} questions
            {' · '}{assessment.status === 'submitted' ? `${assessment.correct_count}/${assessment.question_count} correct (${assessment.accuracy}%)` : 'Awaiting submission'}
          </span>
          <Link className="text-sm font-semibold underline" to={topicModuleLink('/quiz', target, { assessment: assessment.id })}>
            {assessment.status === 'submitted' ? 'Review result' : 'Continue assessment'}
          </Link>
        </li>)}
      </ul>
    </section>
  </div>;
}

function TopicWorkspace({ target, initial, action }: { target: TopicReference; initial: TopicLearning; action: TopicAction }) {
  const { courseId, topicId } = target;
  const { id: studentId } = useStudent();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState(initial.lesson);
  const [topic, setTopic] = useState(initial.topic);
  const [notice, setNotice] = useState('');
  const [attempts] = useState(() => {
    let storage: Storage | undefined;
    try { storage = window.sessionStorage; } catch { /* Retries can still use memory. */ }
    return {
      assessment: createCourseAttempt<TopicAssessmentRequest>(studentId, storage, `assessment:${courseId}:${topicId}`),
      practice: createCourseAttempt<TopicChallengeRequest>(studentId, storage, `practice:${courseId}:${topicId}`),
    };
  });
  const { busy, error, run } = useCourseAction<string>();
  const archived = initial.course_status === 'archived';
  const evidence = initial.mastery.evidence;

  return <>
    <header className="space-y-2">
      <Link to={roadmapTopicLink(target)} className="text-sm font-semibold text-text-secondary hover:underline">← Return to roadmap</Link>
      <p className="wrap-break-word text-sm text-text-secondary">{initial.course_title}</p>
      <h1 className="wrap-break-word text-3xl font-bold sm:text-4xl">{topic.title}</h1>
      <p className="wrap-break-word text-text-secondary">{topic.description}</p>
    </header>
    <section className={`${panel} grid gap-4 sm:grid-cols-2`} aria-label="Topic progress and mastery">
      <div>
        <h2 className="font-bold">Assessment mastery · {masteryLabels[initial.mastery.status]}</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {evidence ? `Latest eligible assessment: ${evidence.correct_count}/${evidence.question_count} correct (${evidence.accuracy}%). `
            : 'No eligible submitted assessment yet. '}
          Requires at least {initial.mastery.threshold}% on a topic assessment with {initial.mastery.minimum_questions} or more questions.
        </p>
      </div>
      <div>
        {archived ? <p className="text-sm">Manual progress · {topicStatuses[topic.status]}</p> :
          <label className="text-sm font-bold">
            Mark progress
            <select className={input} value={topic.status} disabled={Boolean(busy)} onChange={event => {
              const status = event.target.value as TopicStatus;
              void run('Saving topic progress…', 'Could not save topic progress.', async signal => {
                const updated = await coursesApi.setProgress(courseId, topicId, status, signal);
                signal.throwIfAborted();
                setTopic(updated);
                setNotice('Topic progress saved.');
              });
            }}>
              {Object.entries(topicStatuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>}
      </div>
    </section>
    <nav aria-label="Topic learning actions" className="flex flex-wrap gap-2">
      {([['lesson', 'Learn this topic'], ['assessment', 'Take Assessment'], ['practice', 'Start Daily Practice']] as const).map(([kind, label]) => (
        <Link className={kind === action ? primary : secondary} aria-current={kind === action ? 'page' : undefined}
          key={kind} to={learningTopicLink(target, kind)}>{label}</Link>
      ))}
      {!archived && <Link className={secondary} to={topicModuleLink('/tutor', target)}>Ask AI Tutor</Link>}
    </nav>
    {archived && <p className="text-sm text-text-secondary">Resume the course to start new learning activities.</p>}
    {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
    {(busy || notice) && <p role="status" className="text-sm text-text-secondary">{busy || notice}</p>}
    {action === 'lesson' && (lesson ? <LessonArticle lesson={lesson} /> : <section className={panel}>
      <h2 className="mb-2 text-xl font-bold">Topic lesson</h2>
      <p className="mb-4 text-sm text-text-secondary">A generated lesson includes concept explanations, examples and revision points.</p>
      {!archived && <button type="button" className={primary} disabled={Boolean(busy)} onClick={() =>
        void run('Generating your lesson…', 'Could not generate a lesson. Try again.', async signal => {
          setNotice('');
          const saved = await coursesApi.lesson(courseId, topicId, signal);
          signal.throwIfAborted();
          setLesson(saved);
        })}>Generate lesson</button>}
    </section>)}
    {action === 'assessment' && <Assessments data={initial} target={target} archived={archived} busy={Boolean(busy)} onCreate={payload =>
      void run('Generating your assessment…', 'Could not generate an assessment. Try again.', async signal => {
        const key = await attempts.assessment.keyFor(payload);
        signal.throwIfAborted();
        const created = await coursesApi.topicAssessment(courseId, topicId, payload, key, signal);
        signal.throwIfAborted();
        attempts.assessment.finish(key);
        navigate(topicModuleLink('/quiz', target, { assessment: created.id }));
      })} />}
    {action === 'practice' && <>
      {!archived && <ChallengeSetup fixedTopic={topic.title} busy={Boolean(busy)} onCreate={({ topic: _topic, ...payload }) =>
        void run('Creating your daily challenge…', 'Could not start daily practice.', async signal => {
          const key = await attempts.practice.keyFor(payload);
          signal.throwIfAborted();
          const created = await coursesApi.topicChallenge(courseId, topicId, payload, key, signal);
          signal.throwIfAborted();
          attempts.practice.finish(key);
          window.dispatchEvent(new Event(notificationRefreshEvent));
          navigate(topicModuleLink('/daily-quizzes', target, { challenge: created.id }));
        })} />}
      <p className="text-sm text-text-secondary">You can have one active daily challenge at a time.</p>
      <Link to="/daily-quizzes" className={secondary}>View daily challenges</Link>
    </>}
  </>;
}

function OwnedTopic({ target, action }: { target: TopicReference; action: TopicAction }) {
  const { courseId, topicId } = target;
  const load = useCallback((signal: AbortSignal) => coursesApi.topicLearning(courseId, topicId, signal), [courseId, topicId]);
  const { resource, retry } = useDashboardResource(load);
  if (resource.status === 'loading') return <p role="status">Loading topic learning…</p>;
  if (resource.status === 'error') return <section className={panel} role="alert">
    <p>This topic could not be opened.</p>
    <button type="button" className={secondary} onClick={retry}>Try again</button>
    <Link to={roadmapTopicLink(target)} className={secondary}>Return to roadmap</Link>
  </section>;
  return <TopicWorkspace initial={resource.data} action={action} target={target} />;
}

export default function TopicLearningPage() {
  const { courseId, topicId } = useParams();
  const [search] = useSearchParams();
  const selected = search.get('action');
  const action = selected === 'assessment' || selected === 'practice' ? selected : 'lesson';
  const target = topicReference(courseId, topicId);
  return <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6 lg:p-8">
    {target ? <OwnedTopic target={target} key={`${courseId}:${topicId}`} action={action} /> :
      <p role="alert">This topic link is invalid. <Link to="/learning" className="underline">My Learning</Link></p>}
  </div>;
}
