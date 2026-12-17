import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { panel } from '../components/dailyQuiz/styles';
import { CourseForm } from '../components/learning/CourseForm';
import { courseLink } from '../components/learning/courseView';
import { useCourseAction } from '../components/learning/useCourseRequest';
import { useStudent } from '../contexts/authContext';
import { coursesApi } from '../services/api';
import { createCourseAttempt } from '../services/courseCreation';

export default function NewCourse() {
  const student = useStudent();
  const navigate = useNavigate();
  const [attempt] = useState(() => {
    try {
      return createCourseAttempt(student.id, window.sessionStorage);
    } catch {
      return createCourseAttempt(student.id);
    }
  });
  const { busy, error, run } = useCourseAction<'create'>();

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6 lg:p-8">
      <Link to="/learning" className="text-sm font-semibold text-text-secondary hover:underline">← My Learning</Link>
      <header>
        <h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">New course</h1>
        <p className="mt-2 text-sm text-text-secondary">Set a goal and generate a roadmap that fits your starting point and study time.</p>
      </header>
      <section className={panel} aria-label="Course preferences">
        {error && <p role="alert" className="mb-5 rounded-lg bg-error-container p-3 text-sm text-error">{error}</p>}
        <CourseForm busy={Boolean(busy)} submitLabel={busy ? 'Generating roadmap…' : error ? 'Retry generation' : 'Generate roadmap'}
          onSubmit={preferences => void run('create', 'A valid roadmap could not be generated. Try again in a moment.', async signal => {
            const key = await attempt.keyFor(preferences);
            signal.throwIfAborted();
            const course = await coursesApi.create(preferences, key, signal);
            signal.throwIfAborted();
            attempt.finish(key);
            navigate(`${courseLink(course.id)}?continue=1`, { replace: true });
          })} />
        {busy && <p role="status" className="mt-4 text-sm text-text-secondary">Building your curriculum and checking the topic connections. This can take up to a minute.</p>}
      </section>
    </div>
  );
}
