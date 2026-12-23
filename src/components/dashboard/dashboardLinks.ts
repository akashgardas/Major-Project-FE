import type { DashboardActivity } from '../../types/dashboard';

export const quickActions = [
  { title: 'AI Tutor', icon: 'tutor', to: '/tutor', description: 'Understand concepts and study materials.' },
  { title: 'AI Assessment', icon: 'assessment', to: '/quiz', description: 'Check understanding of a topic.' },
  { title: 'Daily Quizzes', icon: 'quiz', to: '/daily-quizzes', description: 'Build a regular practice habit.' },
  { title: 'My Learning', icon: 'course', to: '/learning', description: 'Explore your courses and roadmaps.' },
  { title: 'Learning Planner', icon: 'planner', to: '/learning/planner', description: 'Plan your next learning objective.' },
] as const;

export const activityLabels = {
  assessment_completed: { label: 'Assessment completed', icon: 'quiz' },
  daily_quiz_completed: { label: 'Daily quiz completed', icon: 'event_available' },
  document_uploaded: { label: 'Study document uploaded', icon: 'description' },
  tutor_conversation: { label: 'Tutor conversation', icon: 'chat_bubble' },
} satisfies Record<DashboardActivity['type'], { label: string; icon: string }>;

export function assessmentResultLink(id: string) {
  return `/quiz?${new URLSearchParams({ assessment: id })}`;
}

export function dailyQuizLink(challenge: string, intent: { quiz: string } | { today: '1' }) {
  return `/daily-quizzes?${new URLSearchParams({ challenge, ...intent })}`;
}

export function activityLink(item: DashboardActivity) {
  switch (item.type) {
    case 'assessment_completed': return assessmentResultLink(item.id);
    case 'daily_quiz_completed': return item.challenge_id ? dailyQuizLink(item.challenge_id, { quiz: item.id }) : '/daily-quizzes';
    case 'document_uploaded': return '/tutor';
    case 'tutor_conversation': return `/tutor?${new URLSearchParams({ conversation: item.id })}`;
  }
}
