import type { WorkflowStatus } from '../types/planner';

export function isWorkflowId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function plannerLink(id: string) {
  return `/learning?${new URLSearchParams({ workflow: id })}`;
}

export function plannerAssessmentLink(assessment: string, workflow: string) {
  return `/quiz?${new URLSearchParams({ assessment, workflow })}`;
}

export function plannerChallengeLink(challenge: string) {
  return `/daily-quizzes?${new URLSearchParams({ challenge })}`;
}

export function isResumable(status: WorkflowStatus) {
  return status === 'running' || status === 'awaiting_approval' || status === 'awaiting_student';
}

const storageKey = (studentId: string) => `learnsphere:planner:${studentId}`;

export function recentWorkflowIds(studentId: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey(studentId)) ?? '[]');
    return Array.isArray(ids) ? ids.filter(isWorkflowId).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function rememberWorkflow(studentId: string, id: string) {
  try {
    const ids = [id, ...recentWorkflowIds(studentId).filter(previous => previous !== id)].slice(0, 5);
    localStorage.setItem(storageKey(studentId), JSON.stringify(ids));
  } catch {
    // Direct workflow links still work when browser storage is unavailable.
  }
}
