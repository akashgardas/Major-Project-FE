import type { DashboardActivity, DashboardPerformance, DashboardSummary, WeakSubtopic } from '../../types/dashboard';
import type { DashboardLearning } from '../../types/topicLearning';
import type { CourseProgress } from '../../types/course';
import type { Workflow } from '../../types/planner';
import { workflowLabels } from '../../types/planner';
import { courseLink } from '../learning/courseView';
import { learningTopicLink, roadmapTopicLink } from '../learning/topicLinks';
import { isResumable, plannerLink } from '../../services/plannerLinks';
import { activityLabels, activityLink, dailyQuizLink } from './dashboardLinks';

export type CoursePreview = CourseProgress & { title: string; subject?: string; nextTopic?: string; completed: boolean };
export type DashboardCourseData = { learning: DashboardLearning; previews: CoursePreview[]; additional: DashboardLearning['courses']; completedPreviewUnavailable: boolean };
export type DashboardAction = { title: string; description: string; to: string; kind: 'quiz' | 'course' | 'revision' | 'lesson' | 'plan' | 'tutor' | 'create' };
export type TimelineItem = { key: string; title: string; label: string; kind: DashboardActivity['type'] | 'lesson_generated' | 'topic_progress' | 'assessment_submitted'; timestamp: string; to: string; context?: string };

export function greeting(name: string, now = new Date()) {
  const firstName = name.trim().split(/\s+/u)[0] ?? '';
  const hour = now.getHours();
  const period = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return firstName ? `${period}, ${firstName}` : period;
}

export function todayQuizAction(summary: DashboardSummary | null): DashboardAction | null {
  const today = summary?.today_daily_quiz;
  if (!summary || !today) return null;
  const challenge = summary.active_challenge?.id === today.challenge_id ? summary.active_challenge : null;
  if (today.completed && today.quiz_id) return { title: 'Review today’s results', description: challenge?.topic ?? 'Your completed daily quiz', to: dailyQuizLink(today.challenge_id, { quiz: today.quiz_id }), kind: 'quiz' };
  if (!today.completed && challenge) return { title: today.quiz_id ? 'Continue today’s quiz' : 'Start today’s quiz', description: challenge.topic, to: dailyQuizLink(today.challenge_id, { today: '1' }), kind: 'quiz' };
  return null;
}

export function revisionCandidates(performance: DashboardPerformance | null) {
  return (performance?.weak_subtopics ?? []).filter(item => typeof item.subtopic === 'string' && item.subtopic.trim() && item.question_count > 0 && item.correct_count < item.question_count);
}

export const practiceLink = (subtopic: string) => `/quiz?${new URLSearchParams({ topic: subtopic })}`;

export function revisionAction(item: WeakSubtopic): DashboardAction {
  return { title: 'Revise a subtopic', description: `${item.subtopic} · ${item.correct_count}/${item.question_count} correct`, to: practiceLink(item.subtopic), kind: 'revision' };
}

export function learningActions(summary: DashboardSummary | null, courses: DashboardCourseData | null, performance: DashboardPerformance | null, workflows: Workflow[]) {
  const actions: DashboardAction[] = [];
  const quiz = todayQuizAction(summary);
  if (quiz) actions.push(quiz);
  const course = courses?.previews.find(item => !item.completed);
  const active = course ?? courses?.learning.courses[0];
  if (active) actions.push({ title: 'Continue learning', description: course?.nextTopic ? `${active.title} · ${course.nextTopic}` : active.title, to: `${courseLink(active.course_id)}?continue=1`, kind: 'course' });
  const revision = revisionCandidates(performance)[0];
  if (revision) actions.push(revisionAction(revision));
  const savedLesson = courses?.learning.recent_activity.find(item => item.kind === 'lesson_generated');
  if (savedLesson) actions.push({ title: 'Revisit a saved lesson', description: savedLesson.topic_title, to: learningTopicLink({ courseId: savedLesson.course_id, topicId: savedLesson.topic_id }), kind: 'lesson' });
  else {
    const completed = courses?.previews.find(item => item.completed);
    if (completed) actions.push({ title: 'Revisit a completed course', description: completed.title, to: courseLink(completed.course_id), kind: 'lesson' });
  }
  for (const workflow of workflows.filter(item => isResumable(item.status))) {
    actions.push({ title: 'Resume learning plan', description: `${workflow.topic} · ${workflowLabels[workflow.status]}`, to: plannerLink(workflow.id), kind: 'plan' });
  }
  return actions;
}

export function welcomeAction(actions: DashboardAction[], summary: DashboardSummary | null, courses: DashboardCourseData | null): DashboardAction {
  const pendingQuiz = actions.find(item => item.kind === 'quiz' && item.title !== 'Review today’s results');
  const next = pendingQuiz ?? actions.find(item => item.kind === 'course') ?? actions.find(item => item.kind === 'plan') ?? actions.find(item => item.kind === 'revision') ?? actions[0];
  if (next) {
    const descriptions: Partial<Record<DashboardAction['kind'], string>> = {
      quiz: pendingQuiz ? 'Your daily practice on ' + next.description + ' is ready.' : 'Review your latest daily practice result.',
      course: 'Your next learning step is ' + next.description + '.',
      plan: 'Continue your saved plan for ' + next.description + '.',
      revision: 'Revisit ' + next.description + '.',
      lesson: 'Return to ' + next.description + ' for a revision session.',
    };
    return { ...next, description: descriptions[next.kind] ?? next.description };
  }
  if (summary?.uploaded_documents || summary?.tutor_conversations) return { title: 'Open AI Tutor', description: 'Pick up your study materials or explore another concept.', to: '/tutor', kind: 'tutor' };
  if (courses && courses.learning.active_course_count === 0) return { title: 'Create a course', description: 'Choose a subject and set your next learning goal.', to: '/learning/new', kind: 'create' };
  return { title: 'My Learning', description: 'Explore your personal learning workspace and choose your next step.', to: '/learning', kind: 'course' };
}

const topicLabels = { lesson_generated: 'Lesson generated', topic_progress: 'Progress updated', assessment_submitted: 'Topic assessment submitted' } as const;
export function activityTimeline(items: DashboardActivity[], courseEvents: DashboardLearning['recent_activity'] = []) {
  const combined: TimelineItem[] = [
    ...items.map(item => ({ key: `${item.type}:${item.id}`, kind: item.type, title: item.title, label: activityLabels[item.type].label, timestamp: item.occurred_at, to: activityLink(item) })),
    ...courseEvents.map((item, index) => ({ key: `course:${item.course_id}:${item.topic_id}:${item.kind}:${item.occurred_at}:${index}`, kind: item.kind, title: item.topic_title, context: item.course_title, label: topicLabels[item.kind], timestamp: item.occurred_at, to: roadmapTopicLink({ courseId: item.course_id, topicId: item.topic_id }) })),
  ];
  const time = (value: string) => Number.isFinite(Date.parse(value)) ? Date.parse(value) : -Infinity;
  return combined.sort((a, b) => time(b.timestamp) === time(a.timestamp) ? 0 : time(b.timestamp) - time(a.timestamp));
}

function localDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function weeklyActivity(items: DashboardActivity[], now = new Date()) {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (typeof item.occurred_at !== 'string' || !item.occurred_at.trim()) continue;
    const date = new Date(item.occurred_at);
    if (!Number.isFinite(date.getTime()) || date > now) continue;
    const day = localDay(date);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
    return { day: localDay(date), label: date.toLocaleDateString(undefined, { weekday: 'short' }), date, count: counts.get(localDay(date)) ?? 0 };
  });
}
