import '../components/learning/roadmapWorkspace.css';
import { ArrowRight, BookOpen, GraduationCap, Target, Route, MessageCircle, CalendarDays, ClipboardCheck } from 'lucide-react';
import { SubjectVisual } from '../components/learning/CourseLibrary';
import { subjectTheme } from '../components/learning/library';
import { RoadmapSearch, TopicBadges } from '../components/learning/RoadmapPresentation';
import { ancestors, roadmapCounts, groupCounts, nodeClassification, initialCollapsedGroups } from '../components/learning/roadmapData';
import type { MasteryEvidence, RoadmapFilter } from '../components/learning/roadmapData';
import type { TopicLearning } from '../types/topicLearning';
import { LoadingState, Skeleton } from '../components/ui/LoadingState';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { panel, primary, secondary } from '../components/dailyQuiz/styles';
import { CourseForm } from '../components/learning/CourseForm';
import { CourseProgress } from '../components/learning/CourseProgress';
import { nextTopic, topicStatuses } from '../components/learning/courseView';
import { RoadmapList } from '../components/learning/RoadmapList';
import { learningTopicLink, topicModuleLink } from '../components/learning/topicLinks';
import { courseError, useCourseAction } from '../components/learning/useCourseRequest';
import { coursesApi } from '../services/api';
import { hasApiStatus } from '../services/dailyQuizApi';
import type { Course, CourseProgress as Progress, Roadmap, RoadmapNode, TopicStatus } from '../types/course';

const RoadmapFlow = lazy(() => import('../components/learning/RoadmapFlow'));
const courseIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
type CourseData = { course: Course; roadmap: Roadmap; progress: Progress | null };
type LoadResult = { data: CourseData } | { error: string };

async function loadCourse(id: string, signal: AbortSignal): Promise<LoadResult> {
  try {
    const [course, roadmap, progress] = await Promise.all([
      coursesApi.get(id, signal), coursesApi.roadmap(id, signal), coursesApi.progress(id, signal),
    ]);
    return { data: { course, roadmap, progress } };
  } catch (error) {
    if (hasApiStatus(error, 404) || hasApiStatus(error, 422)) {
      return { error: 'This course is unavailable for the signed-in account.' };
    }
    return { error: courseError(error, 'The course roadmap could not be loaded.') };
  }
}

function TopicPanel({ courseId, topic, nodes, archived, busy, heading, onSelect, onClose, onProgress, recommended, mastery, masteryPending, masteryFailed, hasLesson, groupedCount, collapsed, onToggle }: {
  courseId: string; topic?: RoadmapNode; nodes: RoadmapNode[]; archived: boolean; busy: boolean;
  heading: React.RefObject<HTMLHeadingElement | null>; onSelect: (id: string) => void; onClose: () => void;
  onProgress: (topic: RoadmapNode, status: TopicStatus) => void;
  recommended?: RoadmapNode; mastery?: TopicLearning["mastery"]; masteryPending: boolean; masteryFailed: boolean; hasLesson?: boolean; groupedCount?: number; collapsed: boolean; onToggle: (id: string) => void;
}) {
  const target = topic?.kind === 'topic' ? { courseId, topicId: topic.id } : null;
  return (
    <aside className={panel + " roadmap-topic-panel min-w-0 self-start"} aria-label="Topic details">
      {!topic ? <div className="roadmap-next"><span className="roadmap-detail-icon"><Route size={27} /></span><h2 className="text-xl font-bold">Your next step</h2>{recommended ? <><p className="text-sm text-text-secondary">Continue with a suggested required topic from your saved roadmap.</p><h3 className="font-bold break-words">{recommended.title}</h3><button className={primary} type="button" onClick={() => onSelect(recommended.id)}>View topic <ArrowRight size={17} /></button></> : <p className="text-sm text-text-secondary">Explore your saved curriculum. No unfinished required topic is currently suggested.</p>}</div> : <>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-text-secondary">
              {nodeClassification(topic)}
            </p>
            <h2 tabIndex={-1} ref={heading} className="mt-1 break-words text-xl font-bold tracking-tight">{topic.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-surface-subtle">Close</button>
        </div>
        <div className="mt-3"><TopicBadges node={topic} mastery={mastery} /></div>
        <p className="mt-3 break-words leading-relaxed text-text-secondary">{topic.description}</p>
        {topic.kind !== "topic" && !!groupedCount && <button type="button" className={secondary + " mt-3 w-full"} onClick={() => onToggle(topic.id)} aria-expanded={!collapsed}>{collapsed ? "Expand" : "Collapse"} {groupedCount} topics</button>}
        {target && <nav aria-label="Topic learning actions" className="roadmap-learning-actions">
          <Link className={primary} to={learningTopicLink(target)}><BookOpen size={18} />{archived ? "View topic learning" : hasLesson ? "Review lesson" : "Start learning"}</Link>
          {!archived && <>
            <Link className={secondary} to={topicModuleLink('/tutor', target)}><MessageCircle size={17} />Ask AI Tutor</Link>
            <Link className={secondary} to={learningTopicLink(target, 'assessment')}><ClipboardCheck size={17} />Take Assessment</Link>
            <Link className={secondary} to={learningTopicLink(target, 'practice')}><CalendarDays size={17} />Start Daily Practice</Link>
          </>}
        </nav>}
        <div className="roadmap-detail-section">
          <h3 className="font-bold">Learning objectives</h3>
          {!topic.learning_objectives.length && <p className="text-sm text-text-secondary">No objectives recorded.</p>}
          <ul className="list-disc space-y-2 pl-5 text-sm text-text-secondary">
            {topic.learning_objectives.map((objective, index) => <li className="break-words" key={index}>{objective}</li>)}
          </ul>
        </div>
        {topic.kind === 'topic' && <div className="roadmap-detail-section">
          <h3 className="font-bold">Prerequisites</h3>
          {!topic.prerequisite_ids.length ? <p className="text-sm text-text-secondary">None</p> :
            <ul className="space-y-1">{topic.prerequisite_ids.map(id => {
              const prerequisite = nodes.find(node => node.id === id);
              return prerequisite && <li key={id}>
                <button type="button" className="roadmap-prerequisite"
                  onClick={() => onSelect(id)}>{prerequisite.title}<ArrowRight size={14} /></button>
              </li>;
            })}</ul>}
        </div>}
        {target && <div className="roadmap-detail-section"><h3 className="font-bold flex gap-2 items-center"><GraduationCap size={19} />Assessment mastery</h3>{masteryPending ? <LoadingState>Checking topic evidence</LoadingState> : mastery ? <><p className="text-sm font-semibold">{mastery.status === "mastered" ? "Mastered" : mastery.status === "developing" ? "Developing" : "Insufficient evidence"}</p><p className="text-sm text-text-secondary">{mastery.evidence ? "Latest eligible assessment: " + mastery.evidence.correct_count + "/" + mastery.evidence.question_count + " correct (" + mastery.evidence.accuracy + "%)." : "No eligible submitted assessment yet."}</p><p className="text-xs text-text-secondary">Requires {mastery.threshold}% with at least {mastery.minimum_questions} questions.</p></> : <p className="text-sm text-text-secondary">{masteryFailed ? "Mastery evidence unavailable. Select the topic again to retry." : "Mastery evidence has not been checked."}</p>}</div>}

        <div className="mt-5 space-y-2 border-t border-border-subtle pt-4">
          {topic.kind === 'topic' && !archived ? (
            <label className="block text-sm font-bold">
              Mark progress
              <select
                className="mt-2 block w-full rounded-lg border border-input-border bg-page-bg px-3 py-2.5 text-sm font-normal text-text-primary disabled:opacity-60"
                disabled={busy} value={topic.status} onChange={event => onProgress(topic, event.target.value as TopicStatus)}>
                {Object.entries(topicStatuses).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
              </select>
            </label>
          ) : <p className="text-sm"><strong>Progress</strong> · {topicStatuses[topic.status]}</p>}
          {archived && topic.kind === 'topic' && <p className="text-sm text-text-secondary">Resume the course to update topic progress.</p>}
        </div>
      </>}
    </aside>
  );
}

function CourseWorkspace({ initial }: { initial: CourseData }) {
  const [data, setData] = useState(initial);
  const [search, setSearch] = useSearchParams();
  const [showList, setShowList] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RoadmapFilter>("all");
  const [collapsed, setCollapsed] = useState(() => initialCollapsedGroups(initial.roadmap, search.get("topic") ?? nextTopic(initial.roadmap)?.id));
  const [focusVersion, setFocusVersion] = useState(0);
  const [mastery, setMastery] = useState<MasteryEvidence>({});
  const [lessons, setLessons] = useState<Record<string, boolean>>({});
  const [evidenceRequest, setEvidenceRequest] = useState<{ id: string; failed: boolean; version: number }>();
  const [evidenceVersion, setEvidenceVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTopic = useRef(false);
  const { busy, error, run } = useCourseAction<'progress' | 'archive' | 'resume' | 'preferences' | 'refresh'>();
  const { course, roadmap, progress } = data;
  const archived = course.status === 'archived';
  const recommended = nextTopic(roadmap);
  const selection = search.get('topic') ?? (search.has('continue') ? recommended?.id : undefined);
  const topic = roadmap.nodes.find(node => node.id === selection);
  const selectedTopicId = topic?.kind === "topic" ? topic.id : undefined;
  const counts = useMemo(() => roadmapCounts(roadmap.nodes, mastery), [roadmap.nodes, mastery]);
  const groupSizes = useMemo(() => groupCounts(roadmap.nodes), [roadmap.nodes]);
  const masteryPending = !!selectedTopicId && (evidenceRequest?.id !== selectedTopicId || evidenceRequest.version !== evidenceVersion);
  useEffect(() => {
    if (!selectedTopicId) return;
    const controller = new AbortController();
    void coursesApi.topicLearning(course.id, selectedTopicId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result.topic.id !== selectedTopicId || result.course_id !== course.id) throw new Error("Unexpected topic evidence");
      setMastery(current => ({ ...current, [selectedTopicId]: result.mastery }));
      setLessons(current => ({ ...current, [selectedTopicId]: !!result.lesson }));
      setEvidenceRequest({ id: selectedTopicId, failed: false, version: evidenceVersion });
    }).catch(() => { if (!controller.signal.aborted) setEvidenceRequest({ id: selectedTopicId, failed: true, version: evidenceVersion }); });
    return () => controller.abort();
  }, [course.id, selectedTopicId, evidenceVersion]);

  const toggleGroup = useCallback((id: string) => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  const expandAll = useCallback(() => setCollapsed(new Set()), []);
  function resetFocus() { setQuery(""); setFilter("all"); setSearch({}, { replace: true, preventScrollReset: true }); }

  useEffect(() => {
    if (search.has('continue') && recommended) {
      setSearch({ topic: recommended.id }, { replace: true, preventScrollReset: true });
    }
  }, [recommended, search, setSearch]);

  useEffect(() => {
    if (focusTopic.current && topic) {
      focusTopic.current = false;
      heading.current?.focus();
    }
  }, [topic]);

  function select(id: string) {
    const parents = ancestors(roadmap.nodes, id);
    if (query.trim() && roadmap.nodes.some(node => node.id === id && node.kind === "group")) parents.add(id);
    setCollapsed(current => {
      if (![...parents].some(parent => current.has(parent))) return current;
      return new Set([...current].filter(parent => !parents.has(parent)));
    });
    setFocusVersion(value => value + 1);
    if (id === topic?.id) {
      if (evidenceRequest?.failed) setEvidenceVersion(value => value + 1);
      heading.current?.focus();
      return;
    }
    focusTopic.current = true;
    setSearch({ topic: id }, { replace: true, preventScrollReset: true });
  }

  async function refreshProgress(signal: AbortSignal) {
    const [roadmap, progress] = await Promise.all([
      coursesApi.roadmap(course.id, signal), coursesApi.progress(course.id, signal),
    ]);
    signal.throwIfAborted();
    setData(previous => ({ ...previous, roadmap, progress }));
  }

  function updateProgress(node: RoadmapNode, status: TopicStatus) {
    void run('progress', 'The topic update could not be confirmed. Try again or refresh progress.', async signal => {
      setNotice('');
      const updated = await coursesApi.setProgress(course.id, node.id, status, signal);
      signal.throwIfAborted();
      setData(previous => ({
        ...previous, progress: null,
        roadmap: { ...previous.roadmap, nodes: previous.roadmap.nodes.map(item => item.id === updated.id ? updated : item) },
      }));
      try {
        await refreshProgress(signal);
        setNotice('Topic progress saved.');
      } catch {
        if (!signal.aborted) setNotice('Topic progress saved. Refresh progress to update the course total and grouping statuses.');
      }
    });
  }

  const lifecycle = () => void run(archived ? 'resume' : 'archive', 'The course status could not be confirmed. Try again.', async signal => {
    setNotice('');
    const updated = await (archived ? coursesApi.resume : coursesApi.archive)(course.id, signal);
    signal.throwIfAborted();
    setData(previous => ({ ...previous, course: updated }));
    setNotice(updated.status === 'active' ? 'Course resumed.' : 'Course archived.');
  });

  return (
    <>
      <header className="roadmap-course-header">
        <div className="roadmap-course-identity"><SubjectVisual theme={subjectTheme(course.subject)} large /><div className="min-w-0"><p className="roadmap-course-subject">{course.subject} {archived && <span> · Archived</span>}</p><h1 className="font-headline-xl text-3xl font-bold break-words">{course.title}</h1><p className="roadmap-course-goal">{course.learning_objective}</p></div></div>
        <div className="roadmap-course-preferences"><span><Target size={17} />{course.current_knowledge_level} → {course.target_knowledge_level}</span>{course.duration_days != null && <span><CalendarDays size={17} />{course.duration_days} days</span>}{course.daily_study_minutes != null && <span>{course.daily_study_minutes} min/day</span>}</div>
        <div className="roadmap-course-actions"><button type="button" className="roadmap-header-button" disabled={Boolean(busy)} onClick={lifecycle}>{archived ? "Resume course" : "Archive course"}</button><button type="button" className="roadmap-header-button" disabled={Boolean(busy)} onClick={() => setEditing(value => !value)}>{editing ? "Close preferences" : "Edit preferences"}</button>{!archived && recommended && <button type="button" className="roadmap-header-primary" onClick={() => select(recommended.id)}>Continue learning <ArrowRight size={17} /></button>}</div>
      </header>
      {editing && <section className={panel}>
        <h2 className="mb-2 text-lg font-bold">Course preferences</h2>
        <p className="mb-5 text-sm text-text-secondary">Updates apply to course details. Your existing roadmap stays available.</p>
        <CourseForm initial={course} busy={Boolean(busy)} submitLabel="Save preferences" onSubmit={preferences =>
          void run('preferences', 'Course preferences could not be saved. Try again.', async signal => {
            setNotice('');
            const updated = await coursesApi.update(course.id, preferences, signal);
            signal.throwIfAborted();
            setData(previous => ({ ...previous, course: updated }));
            setEditing(false);
            setNotice('Course preferences saved.');
          })} />
      </section>}
      <section className="roadmap-overview" aria-label="Course progress">
        <div><h2>Required-topic completion</h2><CourseProgress progress={progress} />{(!progress || error) && <button type="button" disabled={Boolean(busy)} className={secondary + " mt-2"} onClick={() => void run("refresh", "Progress could not be refreshed.", async signal => { await refreshProgress(signal); setNotice("Course progress refreshed."); })}>Refresh progress</button>}</div>
        <div><h2>All learning topics</h2><strong>{counts.complete}/{counts.topics}</strong><p>{counts.optionalComplete}/{counts.optional} optional topics completed</p></div>
        <div><h2>Assessment mastery</h2><strong>{counts.checked ? counts.mastered + "/" + counts.checked : "—"}</strong><p>{counts.checked ? "Mastered among " + counts.checked + " checked topics" : "Select a topic to check evidence"}</p></div>
      </section>
      {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
      {busy ? <LoadingState>Saving or refreshing course information</LoadingState> : notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
      <section aria-label="Learning roadmap" className="space-y-3">
        <div className="roadmap-workspace-title">
          <div><h2 className="text-2xl font-bold tracking-tight">Knowledge map</h2><p className="text-sm text-text-secondary">{roadmap.nodes.filter(node => node.kind === "topic").length} learning topics · {roadmap.nodes.filter(node => node.kind === "group").length} topic groups</p></div>

        </div>
        <div className="roadmap-workspace-grid">
          <div className="min-w-0 roadmap-map-column">
            <div className="roadmap-view-toolbar"><RoadmapSearch nodes={roadmap.nodes} query={query} filter={filter} mastery={mastery} onQuery={setQuery} onFilter={setFilter} onSelect={select} />
              <div role="group" aria-label="Roadmap view" className="roadmap-view-switch">
                <button type="button" aria-pressed={!showList} className={!showList ? primary : secondary} onClick={() => setShowList(false)}>Graph view</button>
                <button type="button" aria-pressed={showList} className={showList ? primary : secondary} onClick={() => setShowList(true)}>List view</button>
              </div>
            </div>
            {showList && <div className="roadmap-list-controls"><button type="button" className={secondary} onClick={expandAll}>Expand all groups</button><button type="button" className={secondary} onClick={resetFocus}>Reset focus</button></div>}
            {showList ? <RoadmapList nodes={roadmap.nodes} courseId={course.id} selectedId={topic?.id} onSelect={select} query={query} filter={filter} mastery={mastery} collapsed={collapsed} onToggle={toggleGroup} /> : (
              <Suspense fallback={<LoadingState variant="panel">Opening your interactive roadmap</LoadingState>}>
                <RoadmapFlow graph={roadmap} selectedId={topic?.id} recommendedId={recommended?.id} onSelect={select} collapsed={collapsed} onToggle={toggleGroup} onExpandAll={expandAll} mastery={mastery} query={query} filter={filter} onQuery={setQuery} onFilter={setFilter} focusVersion={focusVersion} onReset={resetFocus} />
              </Suspense>
            )}
          </div>
          <div className="min-w-0 roadmap-detail-column" data-selected={!!topic}>
            <TopicPanel courseId={course.id} topic={topic} nodes={roadmap.nodes} archived={archived} heading={heading}
              busy={Boolean(busy)} onSelect={select} onProgress={updateProgress} onClose={resetFocus} recommended={recommended} mastery={topic ? mastery[topic.id] : undefined} masteryPending={masteryPending} masteryFailed={evidenceRequest?.id === selectedTopicId && !!evidenceRequest?.failed} hasLesson={topic ? lessons[topic.id] : undefined} groupedCount={topic ? groupSizes[topic.id] : undefined} collapsed={!!topic && collapsed.has(topic.id)} onToggle={toggleGroup} />
          </div>
        </div>
      </section>
    </>
  );
}

function RoadmapLoading() {
  return <div className="roadmap-loading-layout">
    <Skeleton label="Loading course details" />
    <div className="roadmap-loading-metrics" aria-hidden="true">
      {[0, 1, 2].map(index => <div className="skeleton-card" key={index}><div className="skeleton-line skeleton-short" /><div className="skeleton-line" /></div>)}
    </div>
    <div className="roadmap-loading-map">
      <LoadingState variant="panel">Preparing your saved knowledge map</LoadingState>
      <div className="roadmap-loading-nodes" aria-hidden="true">
        {[0, 1, 2].map(index => <div className="skeleton-card" key={index}><div className="skeleton-line skeleton-short" /><div className="skeleton-line" /></div>)}
      </div>
    </div>
  </div>;
}

function OwnedRoadmap({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => loadCourse(id, signal), [id]);
  const { resource, retry } = useDashboardResource(load);
  if (resource.status === 'loading') return <RoadmapLoading />;
  if (resource.status === 'ready' && 'data' in resource.data) return <CourseWorkspace initial={resource.data.data} />;
  const error = resource.status === 'ready' && 'error' in resource.data
    ? resource.data.error : 'The course roadmap could not be loaded.';
  return (
    <div className={panel} role="alert">
      <p>{error}</p>
      <button type="button" className={`${secondary} mt-3`} onClick={retry}>Try again</button>
    </div>
  );
}

export default function CourseRoadmap() {
  const { courseId } = useParams();
  return (
    <div className="roadmap-workspace mx-auto max-w-[1700px] space-y-5 p-4 sm:p-6 lg:p-8">
      <Link to="/learning" className="text-sm font-semibold text-text-secondary hover:underline">← My Learning</Link>
      {courseId && courseIdPattern.test(courseId)
        ? <OwnedRoadmap key={courseId} id={courseId} />
        : <p className={panel} role="alert">This course link is invalid.</p>}
    </div>
  );
}
