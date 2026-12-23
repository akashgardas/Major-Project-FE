import type { Challenge, ChallengeDetail, DailyQuizSummary } from '../../types/dailyQuiz';
import { daysBetween } from './dates.ts';

export function calendarCoverage(challenge: ChallengeDetail) {
  const intervals = challenge.scheduled_intervals;
  const knownDays = intervals.reduce((sum, interval) => sum + daysBetween(interval.starts_on, interval.ends_on) + 1, 0);
  return { hasUnknownHistory: knownDays < challenge.duration_days, spansGap: daysBetween(challenge.starts_on, challenge.ends_on) + 1 > challenge.duration_days };
}

export function calendarStatus(challenge: ChallengeDetail, day: string, today: string, quiz?: DailyQuizSummary) {
  if (quiz?.status === 'submitted') return 'Completed';
  if (quiz?.status === 'missed') return 'Missed';
  if (challenge.status === 'cancelled' && challenge.closed_on && day >= challenge.closed_on) return 'No record';
  const intervals = challenge.scheduled_intervals;
  if (!intervals.some(interval => day >= interval.starts_on && day <= interval.ends_on)) {
    const first = intervals[0]?.starts_on;
    return calendarCoverage(challenge).hasUnknownHistory && (!first || day < first) ? 'No record' : 'Outside schedule';
  }
  if (challenge.status === 'active' && day === today) return 'Today';
  return day > today ? 'Upcoming' : 'Missed';
}

export function recentScores(quizzes: DailyQuizSummary[]) {
  return quizzes.filter(quiz => quiz.status === 'submitted' && quiz.accuracy !== null)
    .sort((a, b) => a.quiz_date.localeCompare(b.quiz_date)).slice(-10);
}

export function filterChallenges(history: Challenge[], search: string, status: string) {
  return history.filter(item => (status === 'all' || item.status === status) && item.topic.toLowerCase().includes(search.trim().toLowerCase()));
}

export function suggestedTopics(...groups: string[][]) {
  const seen = new Set<string>();
  return groups.flat().map(topic => topic.trim()).filter(topic => {
    const key = topic.toLowerCase();
    if (!topic || topic.length > 300 || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);
}
