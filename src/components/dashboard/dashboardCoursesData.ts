import { coursesApi } from '../../services/api';
import { courseView, nextTopic } from '../learning/courseView';
import type { DashboardCourseData, CoursePreview } from './dashboardData';

export async function loadDashboardCourses(signal: AbortSignal): Promise<DashboardCourseData> {
  const learning = await coursesApi.dashboardLearning(signal);
  signal.throwIfAborted();
  const previews: CoursePreview[] = [];
  if (learning.courses.length) {
    await Promise.all(learning.courses.slice(0, 2).map(async (course, index) => {
      const [details, roadmap] = await Promise.allSettled([coursesApi.get(course.course_id, signal), coursesApi.roadmap(course.course_id, signal)]);
      signal.throwIfAborted();
      previews[index] = { ...course, subject: details.status === 'fulfilled' ? details.value.subject : undefined, nextTopic: roadmap.status === 'fulfilled' ? nextTopic(roadmap.value)?.title : undefined, completed: false };
    }));
    return { learning, previews, additional: learning.courses.slice(2), completedPreviewUnavailable: false };
  }
  if (learning.active_course_count > 0 || learning.completed_topics === 0) return { learning, previews, additional: [], completedPreviewUnavailable: false };
  // The dashboard summary lists unfinished courses only. Inspect recent unarchived courses for completed previews.
  try {
    const recent = await coursesApi.list(20, 0, signal);
    signal.throwIfAborted();
    const candidates = recent.filter(course => course.status === 'active').slice(0, 4);
    const progress = await Promise.allSettled(candidates.map(course => coursesApi.progress(course.id, signal)));
    signal.throwIfAborted();
    candidates.forEach((course, index) => {
      const result = progress[index];
      if (result.status === 'fulfilled' && courseView(course, result.value) === 'Completed') previews.push({ ...result.value, title: course.title, subject: course.subject, completed: true });
    });
    return { learning, previews: previews.slice(0, 2), additional: [], completedPreviewUnavailable: progress.some(result => result.status === 'rejected') || recent.length === 20 || candidates.length === 4 };
  } catch {
    signal.throwIfAborted();
    return { learning, previews, additional: [], completedPreviewUnavailable: true };
  }
}
