import { Link } from 'react-router-dom';
import { CourseProgress } from '../learning/CourseProgress';
import { courseLink } from '../learning/courseView';
import { roadmapTopicLink } from '../learning/topicLinks';
import { DashboardPending, dashboardPanel, sectionHeading } from './DashboardSections';
import { useDashboardResource } from './useDashboardResource';
import { coursesApi } from '../../services/api';

const activityLabels = {
  lesson_generated: 'Lesson generated',
  topic_progress: 'Progress updated',
  assessment_submitted: 'Assessment submitted',
};

export function DashboardCourses() {
  const { resource, retry } = useDashboardResource(coursesApi.dashboardLearning);
  return <section className={dashboardPanel} aria-labelledby="dashboard-courses">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h2 id="dashboard-courses" className={sectionHeading}>Course learning</h2>
      <Link className="text-sm font-semibold underline" to="/learning">My Learning</Link>
    </div>
    {resource.status !== 'ready'
      ? <DashboardPending label="course learning" error={resource.status === 'error'} retry={retry} />
      : <>
        <p className="mb-4 text-sm text-text-secondary">
          {resource.data.active_course_count} active {resource.data.active_course_count === 1 ? 'course' : 'courses'}
          {' · '}{resource.data.completed_topics} completed {resource.data.completed_topics === 1 ? 'topic' : 'topics'}
        </p>
        {!resource.data.courses.length && <p className="text-sm text-text-secondary">No courses in progress.</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {resource.data.courses.map(course => <li className="min-w-0 space-y-2 rounded-lg border border-border-subtle p-3" key={course.course_id}>
            <h3 className="wrap-break-word font-semibold">{course.title}</h3>
            <CourseProgress progress={course} />
            <Link className="text-sm font-semibold underline" to={`${courseLink(course.course_id)}?continue=1`}>Continue learning</Link>
          </li>)}
        </ul>
        {!!resource.data.recent_activity.length && <div className="mt-5 space-y-2">
          <h3 className="font-bold">Recent topic activity</h3>
          <ul className="divide-y divide-border-subtle">
            {resource.data.recent_activity.map((activity, index) => <li key={index} className="wrap-break-word py-2 text-sm">
              <Link className="font-semibold underline" to={roadmapTopicLink({ courseId: activity.course_id, topicId: activity.topic_id })}>
                {activity.topic_title}
              </Link>
              <span className="text-text-secondary"> · {activity.course_title} · {activityLabels[activity.kind]}</span>
            </li>)}
          </ul>
        </div>}
      </>}
  </section>;
}
