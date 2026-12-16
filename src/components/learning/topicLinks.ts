import { courseLink } from './courseView.ts';

export type TopicReference = { courseId: string; topicId: string };
export type TopicAction = 'lesson' | 'assessment' | 'practice';

export function topicReference(courseId: string | null | undefined, topicId: string | null | undefined): TopicReference | null {
  return courseId && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(courseId)
    && topicId && /^[a-z][a-z0-9_-]{0,39}$/.test(topicId) ? { courseId, topicId } : null;
}

export function roadmapTopicLink({ courseId, topicId }: TopicReference) {
  return `${courseLink(courseId)}?${new URLSearchParams({ topic: topicId })}`;
}

export function learningTopicLink({ courseId, topicId }: TopicReference, action: TopicAction = 'lesson') {
  return `${courseLink(courseId)}/topics/${encodeURIComponent(topicId)}${action === 'lesson' ? '' : `?action=${action}`}`;
}

export function topicModuleLink(path: '/tutor' | '/quiz' | '/daily-quizzes', ref: TopicReference, params = {}) {
  return `${path}?${new URLSearchParams({ ...params, course: ref.courseId, topicId: ref.topicId })}`;
}

export function queryTopicReference(params: URLSearchParams) {
  return topicReference(params.get('course'), params.get('topicId'));
}
