import '../components/learning/topicReading.css';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, MessageCircle, Target } from 'lucide-react';
import { SubjectVisual } from '../components/learning/CourseLibrary';
import { subjectTheme } from '../components/learning/library';
import { LessonReader } from '../components/learning/LessonReader';
import { adjacentTopics } from '../components/learning/lessonReading';
import { LoadingState, Skeleton } from '../components/ui/LoadingState';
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
import type { TopicLearning } from '../types/topicLearning';

const masteryLabels = { insufficient_evidence: 'Insufficient evidence', developing: 'Developing', mastered: 'Mastered' };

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
  const loadRoadmap = useCallback((signal: AbortSignal) => coursesApi.roadmap(courseId, signal), [courseId]);
  const { resource: roadmap } = useDashboardResource(loadRoadmap);
  const neighbors = roadmap.status === "ready" && roadmap.data.course_id === courseId ? adjacentTopics(roadmap.data, topicId) : {};
  const topicNavigation = <nav className="topic-neighbor-nav" aria-label="Previous and next topics">
    {neighbors.previous && <Link to={learningTopicLink({ courseId, topicId: neighbors.previous.id })}><ArrowLeft size={18} /><span><small>Previous topic</small><strong>{neighbors.previous.title}</strong></span></Link>}
    {neighbors.next && <Link to={learningTopicLink({ courseId, topicId: neighbors.next.id })}><span><small>Next topic</small><strong>{neighbors.next.title}</strong></span><ArrowRight size={18} /></Link>}
  </nav>;
  const studyActions = <nav className="topic-study-actions" aria-label="Study actions">
    <Link to={learningTopicLink(target, "assessment")}><ClipboardCheck size={18} />Take Assessment</Link>
    {!archived && <Link to={topicModuleLink("/tutor", target)}><MessageCircle size={18} />Ask AI Tutor</Link>}
    <Link to={learningTopicLink(target, "practice")}><CalendarDays size={18} />Start Daily Practice</Link>
  </nav>;

  return <>
    <nav className="topic-breadcrumb" aria-label="Breadcrumb"><Link to="/learning">My Learning</Link><span aria-hidden="true">/</span><Link to={roadmapTopicLink(target)}>Return to roadmap</Link><span aria-hidden="true">/</span><span aria-current="page">{topic.title}</span></nav>
    <header className="topic-header">
      <SubjectVisual theme={subjectTheme(initial.course_title + " " + topic.title)} large />
      <div className="min-w-0"><p className="topic-course-name">{initial.course_title}</p><h1 className="font-headline-xl">{topic.title}</h1><p className="topic-description">{topic.description}</p>
        <div className="topic-header-status"><span>{topic.required ? "Required topic" : "Optional topic"}</span><span data-status={topic.status}>{topicStatuses[topic.status]}</span></div>
      </div>
    </header>
    <section className="topic-progress-grid" aria-label="Topic progress and mastery">
      <div className="topic-progress-card">
        <div className="topic-progress-title"><span className="topic-progress-icon"><Target size={22} /></span><div><h2>Manual learning progress</h2><p>Your recorded learning status</p></div></div>
        {archived ? <p className="font-semibold">{topicStatuses[topic.status]}</p> :
          <label className="block text-sm font-semibold">Mark progress
            <select className={input} value={topic.status} disabled={Boolean(busy)} onChange={event => {
              const status = event.target.value as TopicStatus;
              void run("Saving topic progress...", "Could not save topic progress.", async signal => {
                const updated = await coursesApi.setProgress(courseId, topicId, status, signal);
                signal.throwIfAborted(); setTopic(updated); setNotice("Topic progress saved.");
              });
            }}>
              {Object.entries(topicStatuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>}
      </div>
      <div className="topic-progress-card" data-mastery={initial.mastery.status}>
        <div className="topic-progress-title"><span className="topic-progress-icon"><GraduationCap size={22} /></span><div><h2>Assessment mastery</h2><p>{masteryLabels[initial.mastery.status]}</p></div></div>
        {evidence ? <div className="topic-mastery-evidence"><strong>{evidence.accuracy === null ? "Score unavailable" : evidence.accuracy + "%"}</strong><span>Latest eligible assessment: {evidence.correct_count}/{evidence.question_count} correct {evidence.accuracy !== null && " (" + evidence.accuracy + "%)"}</span>{evidence.accuracy !== null && <progress value={evidence.accuracy} max={100} aria-label="Eligible assessment score" />}</div> : <p className="topic-mastery-empty">No eligible submitted assessment yet.</p>}
        <p className="text-sm text-text-secondary">Requires at least {initial.mastery.threshold}% on a topic assessment with {initial.mastery.minimum_questions} or more questions.</p>
      </div>
    </section>
    <nav aria-label="Topic learning actions" className="topic-action-tabs">
      {([['lesson', 'Learn this topic'], ['assessment', 'Take Assessment'], ['practice', 'Start Daily Practice']] as const).map(([kind, label]) => (
        <Link className={kind === action ? primary : secondary} aria-current={kind === action ? 'page' : undefined}
          key={kind} to={learningTopicLink(target, kind)}>{label}</Link>
      ))}
      {!archived && <Link className={secondary} to={topicModuleLink('/tutor', target)}>Ask AI Tutor</Link>}
    </nav>
    {archived && <p className="text-sm text-text-secondary">Resume the course to start new learning activities.</p>}
    {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
    {busy && !(action === 'lesson' && !lesson && busy.startsWith('Generating your lesson')) ? <LoadingState variant="panel">{busy}</LoadingState> : notice && <p role="status" className="topic-notice">{notice}</p>}
    {action === "lesson" && (lesson ? <LessonReader lesson={lesson} actions={studyActions} topicNavigation={topicNavigation} /> : <section className="topic-lesson-intro">
      <div className="topic-lesson-intro-main"><div className="topic-intro-icon"><BookOpen size={38} strokeWidth={1.5} /></div><h2>Prepare your lesson</h2>
        <p>A personalized lesson includes concept explanations, practical examples, important concepts and revision points.</p>
        {!archived && <button type="button" className={primary} disabled={Boolean(busy)} onClick={() =>
          void run("Generating your lesson...", "Could not generate a lesson. Try again.", async signal => {
            setNotice(""); const saved = await coursesApi.lesson(courseId, topicId, signal);
            signal.throwIfAborted(); setLesson(saved);
          })}>{busy?.startsWith("Generating your lesson") ? "Generating lesson..." : "Generate lesson"}</button>}
        {busy?.startsWith("Generating your lesson") && <LoadingState variant="panel">Preparing your personalized lesson...</LoadingState>}
      </div>
      <div className="topic-intro-objectives"><h3>Learning objectives</h3>{topic.learning_objectives.length ? <ul>{topic.learning_objectives.map((objective, index) => <li key={index}>{objective}</li>)}</ul> : <p className="text-text-secondary">No objectives recorded for this topic.</p>}</div>
      {topicNavigation}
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
  if (resource.status === 'loading') return <><LoadingState variant="panel">Opening your learning workspace</LoadingState><Skeleton label="Loading topic learning" cards={3} /></>;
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
  return <div className="topic-workspace mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6 lg:p-8">
    {target ? <OwnedTopic target={target} key={`${courseId}:${topicId}`} action={action} /> :
      <p role="alert">This topic link is invalid. <Link to="/learning" className="underline">My Learning</Link></p>}
  </div>;
}
