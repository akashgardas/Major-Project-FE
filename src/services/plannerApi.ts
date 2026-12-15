import type { SessionApi } from './session';
import type { ApprovalStepId, CreateWorkflowRequest, Workflow } from '../types/planner';

const path = '/api/v1/planner/workflows';

export function createPlannerApi(client: Pick<SessionApi, 'request'>) {
  const endpoint = (id: string) => `${path}/${encodeURIComponent(id)}`;
  return {
    create: (payload: CreateWorkflowRequest, signal?: AbortSignal) => client.request<Workflow>(path, {
      method: 'POST', body: JSON.stringify(payload), signal,
    }),
    get: (id: string, signal?: AbortSignal) => client.request<Workflow>(endpoint(id), { signal }),
    approve: (id: string, stepId: ApprovalStepId, signal?: AbortSignal) => client.request<Workflow>(`${endpoint(id)}/approve`, {
      method: 'POST', body: JSON.stringify({ step_id: stepId }), signal,
    }),
    resume: (id: string, signal?: AbortSignal) => client.request<Workflow>(`${endpoint(id)}/continue`, { method: 'POST', signal }),
    cancel: (id: string, signal?: AbortSignal) => client.request<Workflow>(`${endpoint(id)}/cancel`, { method: 'POST', signal }),
  };
}
