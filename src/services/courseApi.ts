import type { Course, CoursePreferences, CourseProgress, Roadmap, RoadmapNode, TopicStatus } from '../types/course';
import type { SessionApi } from './session';
import type { Assessment, GenerateAssessmentRequest } from '../types/assessment';
import type { Challenge, CreateChallenge } from '../types/dailyQuiz';
import type { Conversation } from '../types/tutor';
import type { DashboardLearning, SavedLesson, TopicLearning } from '../types/topicLearning';

export type TopicAssessmentRequest = Omit<GenerateAssessmentRequest, 'topic'> & { confirmed: true };
export type TopicChallengeRequest = Omit<CreateChallenge, 'topic'>;

const base = '/api/v1/courses';
const coursePath = (id: string) => `${base}/${encodeURIComponent(id)}`;
const topicPath = (id: string, topic: string) => `${coursePath(id)}/topics/${encodeURIComponent(topic)}`;

export function createCourseApi(client: Pick<SessionApi, 'request'>) {
  function topicPost<T>(id: string, topic: string, action: string, signal?: AbortSignal, payload?: object, key?: string) {
    return client.request<T>(`${topicPath(id, topic)}/${action}`, {
      method: 'POST', signal, body: payload ? JSON.stringify(payload) : undefined,
      headers: key ? { 'Idempotency-Key': key } : undefined,
    });
  }
  return {
    topicLearning: (id: string, topic: string, signal?: AbortSignal) =>
      client.request<TopicLearning>(`${topicPath(id, topic)}/learning`, { signal }),
    lesson: (id: string, topic: string, signal?: AbortSignal) => topicPost<SavedLesson>(id, topic, 'lesson', signal),
    topicAssessment: (id: string, topic: string, payload: TopicAssessmentRequest, key: string, signal?: AbortSignal) =>
      topicPost<Assessment>(id, topic, 'assessments', signal, payload, key),
    topicChallenge: (id: string, topic: string, payload: TopicChallengeRequest, key: string, signal?: AbortSignal) =>
      topicPost<Challenge>(id, topic, 'daily-practice', signal, payload, key),
    topicTutor: (id: string, topic: string, documentIds: string[], signal?: AbortSignal) =>
      topicPost<Conversation>(id, topic, 'tutor', signal, { document_ids: documentIds }),
    dashboardLearning: (signal: AbortSignal) => client.request<DashboardLearning>('/api/v1/dashboard/learning', { signal }),
    list: (limit: number, offset: number, signal?: AbortSignal) =>
      client.request<Course[]>(`${base}?limit=${limit}&offset=${offset}`, { signal }),
    create: (preferences: CoursePreferences, key: string, signal?: AbortSignal) =>
      client.request<Course>(base, {
        method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(preferences), signal,
      }),
    get: (id: string, signal?: AbortSignal) => client.request<Course>(coursePath(id), { signal }),
    update: (id: string, preferences: Partial<CoursePreferences>, signal?: AbortSignal) =>
      client.request<Course>(coursePath(id), { method: 'PATCH', body: JSON.stringify(preferences), signal }),
    roadmap: (id: string, signal?: AbortSignal) => client.request<Roadmap>(`${coursePath(id)}/roadmap`, { signal }),
    topic: (id: string, topic: string, signal?: AbortSignal) => client.request<RoadmapNode>(topicPath(id, topic), { signal }),
    progress: (id: string, signal?: AbortSignal) =>
      client.request<CourseProgress>(`${coursePath(id)}/progress`, { signal }),
    setProgress: (id: string, topic: string, status: TopicStatus, signal?: AbortSignal) =>
      client.request<RoadmapNode>(`${topicPath(id, topic)}/progress`, {
        method: 'PUT', body: JSON.stringify({ status }), signal,
      }),
    archive: (id: string, signal?: AbortSignal) =>
      client.request<Course>(`${coursePath(id)}/archive`, { method: 'POST', signal }),
    resume: (id: string, signal?: AbortSignal) =>
      client.request<Course>(`${coursePath(id)}/resume`, { method: 'POST', signal }),
  };
}
