import type { AssessmentSummary, AssessmentDifficulty, GenerateAssessmentRequest } from './assessment';
import type { Challenge, CreateChallenge } from './dailyQuiz';

export const workflowKinds = {
  personalized_action_plan: 'Personalized action plan',
  understand_concept: 'Understand a concept',
  improve_topic: 'Improve in a topic',
  identify_weak_subtopics: 'Identify weak subtopics',
  recommend_diagnostic_assessment: 'Recommend a diagnostic assessment',
  recommend_daily_challenge: 'Recommend a daily quiz challenge',
} as const;

export type WorkflowKind = keyof typeof workflowKinds;
export type WorkflowStatus = 'running' | 'awaiting_approval' | 'awaiting_student'
  | 'completed' | 'cancelled' | 'failed' | 'expired';
export const workflowLabels: Record<WorkflowStatus, string> = {
  running: 'In progress', awaiting_approval: 'Approval needed', awaiting_student: 'Waiting for assessment submission',
  completed: 'Completed', cancelled: 'Cancelled', failed: 'Failed', expired: 'Expired',
};
export type StepStatus = 'planned' | 'running' | 'awaiting_approval' | 'awaiting_student'
  | 'completed' | 'failed' | 'skipped';

type Topic = { topic: string };
type Context = Topic & { conversation_id?: string | null };
type WeakSubtopics = { weak_subtopics: string[] };
type StepContracts = {
  get_student_context: {
    arguments: Context;
    result: {
      preferences: {
        educational_level: string | null;
        interests: string[];
        learning_goal: string | null;
        preferred_difficulty: AssessmentDifficulty | null;
      };
      recent_turns: number;
    };
  };
  get_learning_performance: {
    arguments: Topic;
    result: WeakSubtopics & { recent_performance: { topic: string; accuracy: number }[] };
  };
  retrieve_documents: {
    arguments: Topic & { document_ids: string[] };
    result: { sources: { reference: number; document_id: string }[] };
  };
  generate_explanation: {
    arguments: Context & { objective: string };
    result: { text: string; source_references: number[] };
  };
  generate_assessment: { arguments: GenerateAssessmentRequest; result: AssessmentSummary };
  get_assessment_results: {
    arguments: { assessment_id: string };
    result: WeakSubtopics & { assessment: AssessmentSummary };
  };
  recommend_daily_challenge: {
    arguments: Topic & { difficulty: AssessmentDifficulty; observed_accuracy: number[]; focus_subtopics: string[] };
    result: { proposed_challenge: CreateChallenge; focus_subtopics: string[]; active_challenge_id: string | null };
  };
  create_daily_challenge: { arguments: CreateChallenge; result: Challenge };
};

export type ToolName = keyof StepContracts;
export type ApprovalStepId = 'generate_assessment' | 'create_daily_challenge';
export type PlanStep = {
  [Name in ToolName]: {
    id: Name;
    description: string;
    permission: 'read_only' | 'student_approval';
    status: StepStatus;
    arguments: StepContracts[Name]['arguments'];
    result: StepContracts[Name]['result'] | null;
  };
}[ToolName];

export interface Workflow {
  id: string;
  objective: string;
  topic: string;
  workflow_type: WorkflowKind;
  status: WorkflowStatus;
  created_at: string;
  expires_at: string;
  plan: PlanStep[];
  current_step: ToolName | null;
  completed_actions: ToolName[];
  pending_approvals: ToolName[];
  student_participation: { kind: 'submit_assessment'; assessment_id: string } | null;
  recommendations: string[];
  errors: { code: string; message: string; step_id: ToolName | null }[];
  tool_executions: number;
  inference_attempts: number;
}

export interface CreateWorkflowRequest {
  objective: string;
  topic?: string;
  workflow_type?: WorkflowKind;
  conversation_id?: string;
  document_ids?: string[];
}
