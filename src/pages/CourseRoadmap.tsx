import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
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

function TopicPanel({ courseId, topic, nodes, archived, busy, heading, onSelect, onClose, onProgress }: {
  courseId: string; topic?: RoadmapNode; nodes: RoadmapNode[]; archived: boolean; busy: boolean;
  heading: React.RefObject<HTMLHeadingElement | null>; onSelect: (id: string) => void; onClose: () => void;
  onProgress: (topic: RoadmapNode, status: TopicStatus) => void;
}) {
  const target = topic?.kind === 'topic' ? { courseId, topicId: topic.id } : null;
  return (
    <aside className={`${panel} min-w-0 self-start`} aria-label="Topic details">
      {!topic ? <p className="text-sm text-text-secondary">Select a topic to see its objectives and progress.</p> : <>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-text-secondary">
              {topic.kind === 'stage' ? 'Learning stage' : topic.kind === 'group' ? 'Topic group' : topic.required ? 'Required topic' : 'Optional topic'}
            </p>
            <h2 tabIndex={-1} ref={heading} className="mt-1 break-words text-xl font-bold tracking-tight">{topic.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-surface-subtle">Close</button>
        </div>
        <p className="mt-3 break-words text-sm leading-relaxed text-text-secondary">{topic.description}</p>
        <div className="mt-5 space-y-2 border-t border-border-subtle pt-4">
          <h3 className="text-sm font-bold">Learning objectives</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
            {topic.learning_objectives.map((objective, index) => <li className="break-words" key={index}>{objective}</li>)}
          </ul>
        </div>
        {topic.kind === 'topic' && <div className="mt-4 space-y-2">
          <h3 className="text-sm font-bold">Prerequisites</h3>
          {!topic.prerequisite_ids.length ? <p className="text-sm text-text-secondary">None</p> :
            <ul className="space-y-1">{topic.prerequisite_ids.map(id => {
              const prerequisite = nodes.find(node => node.id === id);
              return prerequisite && <li key={id}>
                <button type="button" className="break-words text-left text-sm font-medium underline underline-offset-2"
                  onClick={() => onSelect(id)}>{prerequisite.title}</button>
              </li>;
            })}</ul>}
        </div>}
        {target && <nav aria-label="Topic learning actions" className="mt-5 flex flex-wrap gap-2">
          <Link className={primary} to={learningTopicLink(target)}>{archived ? 'View topic learning' : 'Learn this topic'}</Link>
          {!archived && <>
            <Link className={secondary} to={topicModuleLink('/tutor', target)}>Ask AI Tutor</Link>
            <Link className={secondary} to={learningTopicLink(target, 'assessment')}>Take Assessment</Link>
            <Link className={secondary} to={learningTopicLink(target, 'practice')}>Start Daily Practice</Link>
          </>}
        </nav>}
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
    if (id === topic?.id) {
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
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 break-words text-sm font-medium text-text-secondary">{course.subject}</p>
          <h1 className="break-words font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">{course.title}</h1>
          <p className="mt-2 max-w-2xl break-words text-sm text-text-secondary">{course.learning_objective}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={Boolean(busy)} onClick={lifecycle}>
            {archived ? 'Resume course' : 'Archive course'}
          </button>
          <button type="button" className={secondary} disabled={Boolean(busy)} onClick={() => setEditing(value => !value)}>
            {editing ? 'Close preferences' : 'Edit preferences'}
          </button>
        </div>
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
      <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border-subtle bg-surface-card p-4" aria-label="Course progress">
        <div className="w-full max-w-md sm:flex-1"><CourseProgress progress={progress} /></div>
        {archived && <span className="rounded-lg bg-surface-subtle px-2 py-1 text-sm font-semibold">Archived</span>}
        {!archived && recommended && <button type="button" className={primary} onClick={() => select(recommended.id)}>Continue learning</button>}
        {(!progress || error) && <button type="button" disabled={Boolean(busy)} className={secondary}
          onClick={() => void run('refresh', 'Progress could not be refreshed.', async signal => {
            await refreshProgress(signal);
            setNotice('Course progress refreshed.');
          })}>Refresh progress</button>}
      </section>
      {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
      {(busy || notice) && <p role="status" className="text-sm text-text-secondary">{busy ? 'Saving or refreshing course information…' : notice}</p>}
      <section aria-label="Learning roadmap" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight">Roadmap</h2>
          <div role="group" aria-label="Roadmap view" className="flex gap-2">
            <button type="button" aria-pressed={!showList} className={!showList ? primary : secondary} onClick={() => setShowList(false)}>Graph view</button>
            <button type="button" aria-pressed={showList} className={showList ? primary : secondary} onClick={() => setShowList(true)}>List view</button>
          </div>
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,330px)]">
          <div className="order-2 min-w-0 xl:order-1">
            {showList ? <RoadmapList nodes={roadmap.nodes} selectedId={topic?.id} onSelect={select} /> : (
              <Suspense fallback={<p role="status" className={panel}>Loading the interactive roadmap…</p>}>
                <RoadmapFlow graph={roadmap} selectedId={topic?.id} onSelect={select} />
              </Suspense>
            )}
          </div>
          <div className="order-1 min-w-0 xl:order-2">
            <TopicPanel courseId={course.id} topic={topic} nodes={roadmap.nodes} archived={archived} heading={heading}
              busy={Boolean(busy)} onSelect={select} onProgress={updateProgress} onClose={() => setSearch({}, { replace: true })} />
          </div>
        </div>
      </section>
    </>
  );
}

function OwnedRoadmap({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => loadCourse(id, signal), [id]);
  const { resource, retry } = useDashboardResource(load);
  if (resource.status === 'loading') return <p role="status" className={panel}>Loading the course roadmap…</p>;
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
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 sm:p-6 lg:p-8">
      <Link to="/learning" className="text-sm font-semibold text-text-secondary hover:underline">← My Learning</Link>
      {courseId && courseIdPattern.test(courseId)
        ? <OwnedRoadmap key={courseId} id={courseId} />
        : <p className={panel} role="alert">This course link is invalid.</p>}
    </div>
  );
}
