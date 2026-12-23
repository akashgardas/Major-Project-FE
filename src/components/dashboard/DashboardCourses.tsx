import { ArrowRight, BookOpen, CheckCircle2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourseProgress } from '../learning/CourseProgress';
import { SubjectVisual } from '../learning/CourseLibrary';
import { subjectTheme } from '../learning/library';
import { courseLink } from '../learning/courseView';
import { DashboardPending, dashboardAction, dashboardPanel, dashboardTextLink, sectionHeading } from './DashboardSections';
import type { DashboardCourseData } from './dashboardData';

export function DashboardCourses({ data, error, retry }: { data: DashboardCourseData | null; error: boolean; retry: () => void }) {
  const completed = Boolean(data?.previews.length && data.previews.every(course => course.completed));
  return <section className={dashboardPanel} aria-labelledby="dashboard-courses">
    <div className="dash-section-header"><div><h2 id="dashboard-courses" className={sectionHeading}>Continue learning</h2><p className="text-sm text-text-secondary">{completed ? 'Revisit your completed courses.' : 'Pick up your saved roadmaps.'}</p></div><Link className={dashboardTextLink} to="/learning">My Learning <ArrowRight size={15} aria-hidden="true" /></Link></div>
    {!data ? <DashboardPending label="course learning" error={error} retry={retry} /> : data.previews.length ? <>
      <ul className="dash-course-list">{data.previews.map(course => <li key={course.course_id} className="dash-course-preview" data-subject={subjectTheme(course.subject ?? '')}>
        <SubjectVisual theme={subjectTheme(course.subject ?? '')} large />
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-text-secondary wrap-break-word">{course.subject ?? 'Learning course'}</p><h3 className="mt-1 text-lg font-bold wrap-break-word"><Link to={courseLink(course.course_id)} className="hover:underline">{course.title}</Link></h3></div>{course.completed && <span className="dash-status" data-tone="sage"><CheckCircle2 size={14} aria-hidden="true" />Completed</span>}</div>
          {course.nextTopic && !course.completed && <p className="mt-2 text-sm text-text-secondary wrap-break-word">Next topic · <strong className="text-text-primary">{course.nextTopic}</strong></p>}
          <div className="mt-3"><CourseProgress progress={course} /></div><div className="mt-4 flex flex-wrap items-center gap-3">{!course.completed && <Link className={dashboardAction} to={`${courseLink(course.course_id)}?continue=1`}>Continue learning</Link>}<Link className={course.completed ? dashboardAction : dashboardTextLink} to={courseLink(course.course_id)}>View roadmap</Link></div>
        </div>
      </li>)}</ul>
      {data.additional.length > 0 && <details className="dash-more"><summary>Show {data.additional.length} more courses</summary><ul className="space-y-3 mt-3">{data.additional.map(course => <li key={course.course_id} className="dash-extra-course"><h3 className="font-semibold wrap-break-word">{course.title}</h3><CourseProgress progress={course} /><div className="flex flex-wrap gap-3"><Link className={dashboardTextLink} to={`${courseLink(course.course_id)}?continue=1`}>Continue learning</Link><Link className={dashboardTextLink} to={courseLink(course.course_id)}>View roadmap</Link></div></li>)}</ul></details>}
      {data.learning.active_course_count > data.previews.length + data.additional.length && <Link className={`${dashboardTextLink} mt-4 inline-flex`} to="/learning">View all active courses</Link>}
    </> : <div className="dash-create-course"><span className="dash-icon" data-tone="sage"><BookOpen size={28} aria-hidden="true" /></span><div><h3 className="font-bold">{data.learning.active_course_count ? 'Open your active courses' : 'Start a learning roadmap'}</h3><p className="mt-1 text-sm text-text-secondary">{data.completedPreviewUnavailable ? 'Recent course previews are limited. Find all saved courses in My Learning.' : data.learning.active_course_count ? 'Your active course previews are unavailable.' : 'Choose a subject and create a course around your learning goal.'}</p><div className="mt-4 flex flex-wrap gap-3"><Link className={dashboardAction} to={data.learning.active_course_count ? '/learning' : '/learning/new'}>{data.learning.active_course_count ? 'My Learning' : <><Plus size={17} aria-hidden="true" />Create a course</>}</Link>{!data.learning.active_course_count && <Link className={dashboardTextLink} to="/learning">Browse saved courses</Link>}</div></div></div>}
  </section>;
}
