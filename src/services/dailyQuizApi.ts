import { api } from './api';
import type { AssessmentAnswer } from '../types/assessment';
import type {
  Challenge, ChallengeDetail, CreateChallenge, DailyQuiz, DailyQuizNotification, DailyQuizResult,
} from '../types/dailyQuiz';

const base = '/api/v1/daily-quizzes';
const challengePath = (id: string) => `/challenges/${encodeURIComponent(id)}`;
const quizPath = (id: string) => `/quizzes/${encodeURIComponent(id)}`;
const page = (limit: number, offset: number) => `?limit=${limit}&offset=${offset}`;

function post<T>(path: string, payload?: object) {
  return api.request<T>(base + path, {
    method: 'POST',
    body: payload ? JSON.stringify(payload) : undefined,
  });
}

export const dailyQuizApi = {
  active: (signal?: AbortSignal) => api.request<Challenge | null>(`${base}/challenges/active`, { signal }),
  challenges: (limit: number, offset: number, signal?: AbortSignal) =>
    api.request<Challenge[]>(`${base}/challenges${page(limit, offset)}`, { signal }),
  challenge: (id: string, limit: number, offset: number, signal: AbortSignal) =>
    api.request<ChallengeDetail>(base + challengePath(id) + page(limit, offset), { signal }),
  create: (payload: CreateChallenge) => post<Challenge>('/challenges', payload),
  extend: (id: string, duration_days: CreateChallenge['duration_days']) =>
    post<Challenge>(`${challengePath(id)}/extend`, { duration_days }),
  cancel: (id: string) => post<Challenge>(`${challengePath(id)}/cancel`),
  today: (signal?: AbortSignal) => api.request<DailyQuiz>(`${base}/today`, { signal, cache: 'no-store' }),
  submit: (id: string, answers: AssessmentAnswer[]) => post<DailyQuizResult>(`${quizPath(id)}/submit`, { answers }),
  results: (id: string, signal?: AbortSignal) => api.request<DailyQuizResult>(`${base + quizPath(id)}/results`, { signal }),
  notifications: (limit: number, offset: number, signal: AbortSignal) =>
    api.request<DailyQuizNotification[]>(`${base}/notifications${page(limit, offset)}`, { signal, cache: 'no-store' }),
  unreadCount: (signal: AbortSignal) =>
    api.request<{ unread_count: number }>(`${base}/notifications/unread-count`, { signal, cache: 'no-store' }),
  markRead: (id: string) => post<DailyQuizNotification>(`/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => post<{ marked_read: number }>('/notifications/read-all'),
};

export function hasApiStatus(error: unknown, status: number) {
  return error instanceof Error && 'status' in error && error.status === status;
}

export const notificationRefreshEvent = 'learnsphere:notifications-refresh';
