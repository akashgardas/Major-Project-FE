import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { panel, primary, secondary } from '../components/dailyQuiz/styles';
import { CourseProgress } from '../components/learning/CourseProgress';
import { courseLink, courseView } from '../components/learning/courseView';
import { courseError, useCourseAction } from '../components/learning/useCourseRequest';
import { coursesApi } from '../services/api';
import type { Course, CourseProgress as Progress } from '../types/course';

type Row = { course: Course; progress: Progress | null };
const views = ['Active', 'Completed', 'Archived'] as const;
type View = typeof views[number];

async function loadCourses(signal: AbortSignal): Promise<{ rows: Row[] } | { error: string }> {
  try {
    const courses = new Map<string, Course>();
    for (let offset = 0; ; offset += 50) {
      const page = await coursesApi.list(50, offset, signal);
      page.forEach(course => courses.set(course.id, course));
      if (page.length < 50) break;
    }
    const rows: Row[] = [];
    const published = [...courses.values()];
    for (let index = 0; index < published.length; index += 6) {
      const batch = published.slice(index, index + 6);
      const values = await Promise.allSettled(batch.map(course => coursesApi.progress(course.id, signal)));
      signal.throwIfAborted();
      batch.forEach((course, position) => {
        const result = values[position];
        rows.push({ course, progress: result.status === 'fulfilled' ? result.value : null });
      });
    }
    return { rows };
  } catch (error) {
    return { error: courseError(error, 'Your courses could not be loaded.') };
  }
}

function CourseShelf({ initialRows, retry }: { initialRows: Row[]; retry: () => void }) {
  const [rows, setRows] = useState(initialRows);
  const [view, setView] = useState<View>(initialRows.some(row => courseView(row.course, row.progress) === 'Active')
    ? 'Active' : initialRows.some(row => courseView(row.course, row.progress) === 'Completed') ? 'Completed' : 'Archived');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useCourseAction<string>();
  const visible = rows.filter(row => courseView(row.course, row.progress) === view);

  const changeStatus = (course: Course) => void run(course.id, 'The course status could not be saved. Try again.', async signal => {
    const updated = await (course.status === 'active' ? coursesApi.archive : coursesApi.resume)(course.id, signal);
    signal.throwIfAborted();
    setRows(previous => previous.map(row => row.course.id === updated.id ? { ...row, course: updated } : row));
    setNotice(updated.status === 'archived' ? 'Course archived.' : 'Course resumed.');
  });

  return (
    <section aria-label="Your courses" className="space-y-5">
      <div role="group" aria-label="Course status views" className="flex w-full flex-wrap gap-1 border-b border-border-subtle">
        {views.map(label => (
          <button key={label} type="button" aria-pressed={view === label} onClick={() => { setView(label); setNotice(''); }}
            className={`border-b-2 px-3 py-3 text-sm font-semibold sm:px-5 ${view === label
              ? 'border-copper text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>
            {label}
          </button>
        ))}
      </div>
      {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
      {rows.some(row => !row.progress) && (
        <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">
          Some course progress could not be loaded. <button type="button" className={secondary} disabled={Boolean(busy)} onClick={retry}>Refresh courses</button>
        </div>
      )}
      {!visible.length && <p className="rounded-xl border border-dashed border-border-subtle p-6 text-sm text-text-secondary">No {view.toLowerCase()} courses.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {visible.map(({ course, progress }) => (
          <article key={course.id} className={`${panel} flex min-w-0 flex-col gap-5`}>
            <div>
              <p className="break-words text-sm font-medium text-text-secondary">{course.subject}</p>
              <h2 className="mt-1 break-words text-xl font-bold tracking-tight">
                <Link className="hover:underline" to={courseLink(course.id)}>{course.title}</Link>
              </h2>
              <p className="mt-2 line-clamp-2 break-words text-sm text-text-secondary">{course.learning_objective}</p>
            </div>
            <CourseProgress progress={progress} />
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Link className={primary} to={courseLink(course.id) + (view === 'Active' ? '?continue=1' : '')}>
                {view === 'Active' ? 'Continue learning' : 'View roadmap'}
              </Link>
              <button type="button" disabled={Boolean(busy)} className={secondary} onClick={() => changeStatus(course)}>
                {course.status === 'active' ? 'Archive' : 'Resume course'}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function MyLearning() {
  const { resource, retry } = useDashboardResource(loadCourses);

  return (
    <div className="mx-auto max-w-[1280px] space-y-7 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">My Learning</h1>
          <p className="mt-2 text-sm text-text-secondary sm:text-base">Explore your roadmaps and pick up where you left off.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/learning/planner" className={secondary}>Learning Planner</Link>
          <Link to="/learning/new" className={primary}>New course</Link>
        </div>
      </header>
      {resource.status === 'loading' && <p role="status" className={panel}>Loading your courses…</p>}
      {resource.status === 'error' && <LoadError error="Your courses could not be loaded." retry={retry} />}
      {resource.status === 'ready' && ('rows' in resource.data ? (
        resource.data.rows.length ? <CourseShelf initialRows={resource.data.rows} retry={retry} /> : (
          <section className="rounded-2xl border border-dashed border-border-subtle bg-surface-subtle px-6 py-14 text-center">
            <h2 className="text-xl font-bold">Start your first course</h2>
            <p className="mx-auto mb-5 mt-2 max-w-md text-sm text-text-secondary">Choose a subject and a learning goal to build your first roadmap.</p>
            <Link to="/learning/new" className={primary}>Create a course</Link>
          </section>
        )
      ) : <LoadError error={resource.data.error} retry={retry} />)}
    </div>
  );
}

function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return <div role="alert" className={`${panel} flex flex-wrap items-center gap-3`}>
    <p>{error}</p><button type="button" className={secondary} onClick={retry}>Try again</button>
  </div>;
}
