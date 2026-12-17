import { SessionApi } from './session';
import { createPlannerApi } from './plannerApi';
import { createCourseApi } from './courseApi';
import type {
  Assessment,
  AssessmentAnswer,
  AssessmentResult,
  AssessmentSummary,
  GenerateAssessmentRequest,
} from '../types/assessment';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
const ASSESSMENTS_PATH = '/api/v1/assessments';

class ApiService extends SessionApi {
  public generateAssessment(payload: GenerateAssessmentRequest): Promise<Assessment> {
    return this.request(`${ASSESSMENTS_PATH}/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public getAssessment(id: string, signal?: AbortSignal): Promise<Assessment> {
    return this.request(`${ASSESSMENTS_PATH}/${encodeURIComponent(id)}`, { signal });
  }

  public submitAssessment(id: string, answers: AssessmentAnswer[]): Promise<AssessmentResult> {
    return this.request(`${ASSESSMENTS_PATH}/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });
  }

  public getAssessmentResults(id: string, signal?: AbortSignal): Promise<AssessmentResult> {
    return this.request(`${ASSESSMENTS_PATH}/${encodeURIComponent(id)}/results`, { signal });
  }

  public listAssessments(limit: number, offset: number, signal: AbortSignal): Promise<AssessmentSummary[]> {
    return this.request(`${ASSESSMENTS_PATH}?limit=${limit}&offset=${offset}`, { signal });
  }
}

export const api = new ApiService(API_BASE_URL);
export const plannerApi = createPlannerApi(api);
export const coursesApi = createCourseApi(api);
