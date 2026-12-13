import { api } from './api';
import type { DashboardActivity, DashboardPerformance, DashboardSummary } from '../types/dashboard';

const base = '/api/v1/dashboard';

export const dashboardApi = {
  summary: (signal: AbortSignal) => api.request<DashboardSummary>(`${base}/summary`, { signal }),
  activity: (signal: AbortSignal) => api.request<DashboardActivity[]>(`${base}/activity?limit=8`, { signal }),
  performance: (signal: AbortSignal) => api.request<DashboardPerformance>(`${base}/performance?limit=10`, { signal }),
};
