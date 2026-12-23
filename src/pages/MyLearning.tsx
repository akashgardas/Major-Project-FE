import { useEffect, useRef, useState } from 'react';
import { Grid2X2, List, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState, Skeleton } from '../components/ui/LoadingState';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { panel, primary, secondary } from '../components/dailyQuiz/styles';
import { useStudent } from '../contexts/authContext';
import { coursesApi } from '../services/api';
import { courseError, useCourseAction } from '../components/learning/useCourseRequest';
import { CourseForm } from '../components/learning/CourseForm';
import { ContinueLearning, CreateCourseCard, ExploreSubjects, LibraryBanner, LibraryCourseCard, LibraryEmpty, LibraryOverview } from '../components/learning/CourseLibrary';
import { allMasteryTargets, continueCourse, filterLibrary, libraryCounts, libraryViews, masteryKey, masteryTargets, remainingMasteryTargets, resolvedProgress, subjectSuggestions } from '../components/learning/library';
import type { LibraryCourse, LibraryData, LibrarySort, LibraryView, MasteryMap } from '../components/learning/library';
import type { Course, CoursePreferences } from '../types/course';
import '../components/learning/courseLibrary.css';

async function listAllCourses(signal: AbortSignal) {
  const courses = new Map<string, Course>();
  for (let offset = 0; ; offset += 50) {
    const page = await coursesApi.list(50, offset, signal);
    signal.throwIfAborted();
    page.forEach(course => courses.set(course.id, course));
    if (page.length < 50) break;
  }
  return [...courses.values()];
}

async function loadCourses(signal: AbortSignal): Promise<LibraryData | { error: string }> {
  try {
    const [published, learning] = await Promise.allSettled([listAllCourses(signal), coursesApi.dashboardLearning(signal)]);
    signal.throwIfAborted();
    if (published.status === 'rejected') throw published.reason;
    const rows: LibraryCourse[] = [];
    for (let index = 0; index < published.value.length; index += 4) {
      const batch = published.value.slice(index, index + 4);
      const values = await Promise.all(batch.map(async course => {
        const [progress, roadmap] = await Promise.allSettled([coursesApi.progress(course.id, signal), coursesApi.roadmap(course.id, signal)]);
        return { course, progress: progress.status === 'fulfilled' ? progress.value : null, roadmap: roadmap.status === 'fulfilled' ? roadmap.value : null };
      }));
      signal.throwIfAborted();
      rows.push(...values);
    }
    return { rows, learning: learning.status === 'fulfilled' ? learning.value : null };
  } catch (error) {
    return { error: courseError(error, 'Your courses could not be loaded.') };
  }
}

function CourseShelf({ initial, retry }: { initial: LibraryData; retry: () => void }) {
  const [rows, setRows] = useState(initial.rows);
  const [view, setView] = useState<LibraryView>('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<LibrarySort>('recent');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Course | null>(null);
  const [editAttempted, setEditAttempted] = useState(false);
  const [mastery, setMastery] = useState<MasteryMap>({});
  const [targets, setTargets] = useState(() => masteryTargets(initial.rows, initial.learning));
  const [masteryLoading, setMasteryLoading] = useState(targets.length > 0);
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, run } = useCourseAction<string>();
  const data = { rows, learning: initial.learning };
  const counts = libraryCounts(rows);
  const visible = filterLibrary(rows, view, search, sort, data.learning);
  const recommended = continueCourse(rows, data.learning);
  const knownMasteryTotal = allMasteryTargets(rows).length;

  function checkRemainingMastery() {
    if (masteryLoading) return;
    const remaining = remainingMasteryTargets(rows, mastery);
    if (!remaining.length) return;
    setMasteryLoading(true);
    setTargets(remaining);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadMastery() {
      for (let index = 0; index < targets.length; index += 4) {
        const batch = targets.slice(index, index + 4);
        const values = await Promise.allSettled(batch.map(({ courseId, topic }) => coursesApi.topicLearning(courseId, topic.id, controller.signal)));
        if (controller.signal.aborted) return;
        const available: MasteryMap = {};
        values.forEach((value, position) => {
          if (value.status === 'fulfilled') available[masteryKey(batch[position].courseId, batch[position].topic.id)] = value.value.mastery.status;
        });
        setMastery(previous => ({ ...previous, ...available }));
      }
      if (!controller.signal.aborted) setMasteryLoading(false);
    }
    void loadMastery();
    return () => controller.abort();
  }, [targets]);

  useEffect(() => {
    if (editing && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [editing]);

  const changeStatus = (course: Course) => void run(course.id, 'The course status could not be saved. Try again.', async signal => {
    setNotice('');
    const updated = await (course.status === 'active' ? coursesApi.archive : coursesApi.resume)(course.id, signal);
    signal.throwIfAborted();
    setRows(previous => previous.map(row => row.course.id === updated.id ? { ...row, course: updated } : row));
    setNotice(updated.status === 'archived' ? 'Course archived.' : 'Course resumed.');
  });

  const savePreferences = (preferences: CoursePreferences) => {
    if (!editing) return;
    setEditAttempted(true);
    setNotice('');
    void run('edit', 'Course preferences could not be saved. Try again.', async signal => {
      const updated = await coursesApi.update(editing.id, preferences, signal);
      signal.throwIfAborted();
      setRows(previous => previous.map(row => row.course.id === updated.id ? { ...row, course: updated } : row));
      setNotice('Course preferences saved.');
      dialog.current?.close();
      setEditing(null);
    });
  };

  return <>
    <LibraryOverview data={data} mastery={mastery} masteryLoading={masteryLoading} masteryTotal={knownMasteryTotal} onCheckRemaining={checkRemainingMastery} />
    {recommended && <ContinueLearning row={recommended} mastery={mastery} />}
    <section aria-label="Your courses" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold tracking-tight">Your courses</h2><p className="mt-1 text-sm text-text-secondary">Browse and manage your saved learning roadmaps.</p></div><div role="group" aria-label="Course layout" className="library-layout-toggle"><button type="button" title="Grid view" aria-label="Grid view" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><Grid2X2 size={19} aria-hidden="true" /></button><button type="button" title="List view" aria-label="List view" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List size={20} aria-hidden="true" /></button></div></div>
      <div className="library-filter-bar"><div role="group" aria-label="Course status views" className="library-tabs">{libraryViews.map(label => <button key={label} type="button" data-view={label} aria-pressed={view === label} onClick={() => { setView(label); setNotice(''); }}>{label}<span className="library-tab-count">{counts[label]}</span></button>)}</div><div className="library-search-sort"><label className="library-search"><Search size={18} aria-hidden="true" /><input aria-label="Search courses" value={search} placeholder="Search courses" onChange={event => setSearch(event.target.value)} /></label><select aria-label="Sort courses" value={sort} onChange={event => setSort(event.target.value as LibrarySort)}><option value="recent">Recent activity</option><option value="title">Course name</option><option value="progress">Progress</option></select></div></div>
      {notice && <p role="status" className="rounded-lg bg-success-container p-3 text-sm text-success-text">{notice}</p>}
      {error && !editing && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error-clr">{error}</p>}
      {rows.some(row => !resolvedProgress(row) || !row.roadmap) && <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">Some course progress or previews are unavailable.<button type="button" className={secondary} disabled={Boolean(busy)} onClick={retry}>Refresh courses</button></div>}
      {!visible.length ? <LibraryEmpty title={!rows.length && view === 'All' ? 'Start your first course' : search.trim() ? 'No matching courses' : `No ${view.toLowerCase()} courses`}>
        <p className="max-w-md text-sm text-text-secondary">{search.trim() ? 'Try another course name or subject.' : view === 'Completed' ? 'Courses appear here when you complete all required topics.' : view === 'Archived' ? 'Archived courses remain available here when you want to resume.' : 'Choose a subject and a learning goal to build a personal roadmap.'}</p>
        {search.trim() ? <button type="button" className={secondary} onClick={() => setSearch('')}>Clear search</button> : (view === 'All' || view === 'Active') && <Link to="/learning/new" className={primary}>Create a course</Link>}
      </LibraryEmpty> : <div className="library-course-grid" data-layout={layout}>
        {visible.map(row => <LibraryCourseCard key={row.course.id} row={row} mastery={mastery} busy={Boolean(busy)} onEdit={() => { setEditAttempted(false); setEditing(row.course); }} onStatus={() => changeStatus(row.course)} />)}
        {!search.trim() && (view === 'All' || view === 'Active') && <CreateCourseCard />}
      </div>}
    </section>
    {editing && <dialog ref={dialog} className="library-edit-dialog" aria-labelledby="library-edit-title" onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => setEditing(null)}><div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 id="library-edit-title" className="text-xl font-bold">Edit course preferences</h2><p className="mt-1 text-sm text-text-secondary">Your saved roadmap and topic progress remain available.</p></div><button type="button" className={secondary} disabled={Boolean(busy)} onClick={() => dialog.current?.close()}>Close</button></div>{editAttempted && error && <p role="alert" className="mb-3 rounded-lg bg-error-container p-3 text-sm text-error-clr">{error}</p>}<CourseForm initial={editing} busy={Boolean(busy)} submitLabel="Save preferences" onSubmit={savePreferences} /></dialog>}
  </>;
}

export default function MyLearning() {
  const student = useStudent();
  const { resource, retry } = useDashboardResource(loadCourses);
  return <div className="learning-library mx-auto max-w-[1480px] space-y-8 p-4 sm:p-7 lg:p-10">
    <LibraryBanner />
    {resource.status === 'loading' && <><LoadingState>Preparing your learning library</LoadingState><Skeleton label="Loading course progress and saved roadmaps" cards={3} /></>}
    {resource.status === 'error' && <LoadError error="Your courses could not be loaded." retry={retry} />}
    {resource.status === 'ready' && ('rows' in resource.data ? <CourseShelf initial={resource.data} retry={retry} /> : <LoadError error={resource.data.error} retry={retry} />)}
    <ExploreSubjects suggestions={subjectSuggestions(student)} />
  </div>;
}

function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return <div role="alert" className={`${panel} flex flex-wrap items-center gap-3`}><p>{error}</p><button type="button" className={secondary} onClick={retry}>Try again</button></div>;
}
