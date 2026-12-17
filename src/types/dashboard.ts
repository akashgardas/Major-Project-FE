import type { AssessmentDifficulty } from './assessment';
import type { Challenge } from './dailyQuiz';

export interface DashboardSummary {
  completed_assessments: number;
  average_assessment_percentage: number | null;
  completed_daily_quizzes: number;
  current_daily_quiz_streak: number;
  longest_daily_quiz_streak: number;
  daily_quiz_accuracy: number | null;
  active_challenge: Challenge | null;
  today_daily_quiz: {
    challenge_id: string;
    quiz_id: string | null;
    quiz_date: string;
    completed: boolean;
  } | null;
  uploaded_documents: number;
  tutor_conversations: number;
}

export type DashboardActivityType = 'assessment_completed' | 'daily_quiz_completed' | 'document_uploaded' | 'tutor_conversation';

export interface DashboardActivity {
  id: string;
  type: DashboardActivityType;
  title: string;
  occurred_at: string;
  challenge_id: string | null;
}

export interface AssessmentPerformance {
  id: string;
  topic: string;
  difficulty: AssessmentDifficulty;
  question_count: number;
  correct_count: number;
  accuracy: number;
  submitted_at: string;
}

export interface WeakSubtopic {
  subtopic: string;
  correct_count: number;
  question_count: number;
  accuracy: number;
}

export interface DashboardPerformance {
  assessments: AssessmentPerformance[];
  weak_subtopics: WeakSubtopic[];
}
