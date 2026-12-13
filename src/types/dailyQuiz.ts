import type { AssessmentDifficulty, AssessmentQuestion, GradedQuestion } from './assessment';

export const challengeDurations = [7, 15, 30] as const;
export const dailyQuestionCounts = [1, 3, 5, 10] as const;
export const defaultChallengeTimezone = 'Asia/Kolkata';

export interface CreateChallenge {
  topic: string;
  duration_days: (typeof challengeDurations)[number];
  questions_per_day: (typeof dailyQuestionCounts)[number];
  difficulty: AssessmentDifficulty;
  timezone?: string;
}

export interface Challenge extends Omit<CreateChallenge, 'duration_days' | 'timezone'> {
  id: string;
  duration_days: number;
  timezone: string;
  status: 'active' | 'completed' | 'expired' | 'cancelled';
  starts_on: string;
  ends_on: string;
  closed_on: string | null;
  completed_days: number;
  remaining_days: number;
  progress_percent: number;
  accuracy: number | null;
  current_streak: number;
  longest_streak: number;
}

export interface DailyQuizSummary {
  id: string;
  challenge_id: string;
  quiz_date: string;
  difficulty: AssessmentDifficulty;
  question_count: number;
  status: 'pending' | 'submitted' | 'missed' | 'closed';
  submitted_at: string | null;
  correct_count: number | null;
  accuracy: number | null;
}

export interface DailyQuiz extends DailyQuizSummary {
  questions: AssessmentQuestion[];
}

export interface DailyQuizResult extends DailyQuizSummary {
  status: 'submitted';
  submitted_at: string;
  correct_count: number;
  accuracy: number;
  questions: GradedQuestion[];
}

export interface ChallengeDetail extends Challenge {
  quizzes: DailyQuizSummary[];
  scheduled_intervals: { starts_on: string; ends_on: string }[];
}

export interface DailyQuizNotification {
  id: string;
  challenge_id: string;
  kind: 'quiz_available' | 'two_days_remaining' | 'final_day' | 'challenge_completed' | 'challenge_expired';
  local_date: string;
  message: string;
  created_at: string;
  read_at: string | null;
}
