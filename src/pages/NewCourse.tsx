import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Route } from 'lucide-react';
import { CourseForm } from '../components/learning/CourseForm';
import { CourseSetupFields } from '../components/learning/CourseSetupFields';
import { courseLink } from '../components/learning/courseView';
import { normalizeSubject, subjectSuggestions } from '../components/learning/library';
import { useCourseAction } from '../components/learning/useCourseRequest';
import { useStudent } from '../contexts/authContext';
import { coursesApi } from '../services/api';
import { createCourseAttempt } from '../services/courseCreation';
import '../components/learning/courseLibrary.css';

export default function NewCourse() {
  const student = useStudent();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const subject = normalizeSubject(params.get('subject'));
  const [attempt] = useState(() => {
    try {
      return createCourseAttempt(student.id, window.sessionStorage);
    } catch {
      return createCourseAttempt(student.id);
    }
  });
  const { busy, error, run } = useCourseAction<'create'>();
  const submitLabel = busy ? 'Generating roadmap\u2026' : error ? 'Retry generation' : 'Generate roadmap';

  return <div className="learning-library course-setup-page mx-auto max-w-[1480px] space-y-6 p-4 sm:p-7 lg:p-10">
    <Link to="/learning" className="library-text-link"><ArrowLeft size={17} aria-hidden="true" />My Learning</Link>
    <header className="course-setup-banner"><div><h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">New course</h1><p className="mt-2 max-w-xl text-[#dce6eb]">Build a learning roadmap around your goal, starting point and available study time.</p></div><span className="course-setup-banner-icon" aria-hidden="true"><Route size={48} strokeWidth={1.5} /></span></header>
    {error && <p role="alert" className="rounded-xl border border-error-clr/30 bg-error-container p-4 text-sm text-error-clr">{error}</p>}
    <section aria-label="Course preferences">
      <CourseForm key={subject} renderSetup={id => <CourseSetupFields id={id} setup={{ subject, suggestions: subjectSuggestions(student), profileGoal: student.learning_goals }} busy={Boolean(busy)} submitLabel={submitLabel} />} busy={Boolean(busy)} submitLabel={submitLabel}
        onSubmit={preferences => void run('create', 'A valid roadmap could not be generated. Try again in a moment.', async signal => {
          const key = await attempt.keyFor(preferences);
          signal.throwIfAborted();
          const course = await coursesApi.create(preferences, key, signal);
          signal.throwIfAborted();
          attempt.finish(key);
          navigate(`${courseLink(course.id)}?continue=1`, { replace: true });
        })} />
    </section>
  </div>;
}
