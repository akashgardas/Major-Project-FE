import type { Course, CourseProgress, Roadmap, TopicStatus } from '../../types/course';

export const topicStatuses: Record<TopicStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

export const courseLink = (id: string) => `/learning/courses/${encodeURIComponent(id)}`;

export function courseView(course: Course, progress: CourseProgress | null) {
  if (course.status === 'archived') return 'Archived';
  if (progress && progress.required_topics > 0 && progress.completed_required_topics === progress.required_topics) {
    return 'Completed';
  }
  return 'Active';
}

export function nextTopic(roadmap: Roadmap) {
  const required = roadmap.nodes.filter(node => node.kind === 'topic' && node.required && node.status !== 'completed');
  const completed = new Set(roadmap.nodes.filter(node => node.status === 'completed').map(node => node.id));
  return required.find(node => node.status === 'in_progress')
    ?? required.find(node => node.prerequisite_ids.every(id => completed.has(id)))
    ?? required[0];
}
