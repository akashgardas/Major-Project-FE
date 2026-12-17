export const assessmentDifficulties = ['easy', 'medium', 'hard'] as const;
export const assessmentQuestionCounts = [5, 10, 15, 20] as const;
export const optionLabels = ['A', 'B', 'C', 'D'] as const;

export type AssessmentDifficulty = (typeof assessmentDifficulties)[number];
export type AssessmentQuestionCount = (typeof assessmentQuestionCounts)[number];
export type OptionIndex = 0 | 1 | 2 | 3;

export interface GenerateAssessmentRequest {
  topic: string;
  difficulty: AssessmentDifficulty;
  question_count: AssessmentQuestionCount;
}

export interface AssessmentSummary extends GenerateAssessmentRequest {
  id: string;
  created_at: string;
  status: 'pending' | 'submitted';
  submitted_at: string | null;
  correct_count: number | null;
  accuracy: number | null;
}

export interface AssessmentQuestion {
  id: string;
  question_text: string;
  options: [string, string, string, string];
  subtopic: string;
  difficulty: AssessmentDifficulty;
}

export interface Assessment extends AssessmentSummary {
  questions: AssessmentQuestion[];
}

export interface AssessmentAnswer {
  question_id: string;
  selected_option: OptionIndex;
}

export interface GradedQuestion extends AssessmentQuestion {
  selected_option: OptionIndex;
  correct_option: OptionIndex;
  is_correct: boolean;
  explanation: string;
}

export interface SubtopicAccuracy {
  subtopic: string;
  correct_count: number;
  question_count: number;
  accuracy: number;
}

export interface AssessmentResult extends AssessmentSummary {
  status: 'submitted';
  submitted_at: string;
  correct_count: number;
  accuracy: number;
  questions: GradedQuestion[];
  subtopic_accuracy: SubtopicAccuracy[];
  revision_recommendations: string[];
}
