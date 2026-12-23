import type { Course, CourseProgress, Roadmap, RoadmapNode } from '../../types/course';
import type { DashboardLearning, TopicLearning } from '../../types/topicLearning';
import type { StudentProfile } from '../../types/student';
import { courseLink, courseView, nextTopic } from './courseView.ts';

export type LibraryCourse = { course: Course; progress: CourseProgress | null; roadmap: Roadmap | null };
export type LibraryData = { rows: LibraryCourse[]; learning: DashboardLearning | null };
export type MasteryStatus = TopicLearning['mastery']['status'];
export type MasteryMap = Record<string, MasteryStatus>;
export const libraryViews = ['All', 'Active', 'Completed', 'Archived'] as const;
export type LibraryView = typeof libraryViews[number];
export type LibrarySort = 'recent' | 'title' | 'progress';
export type SubjectTheme = 'programming' | 'data' | 'math' | 'psychology' | 'web' | 'database' | 'science' | 'general';
export type SubjectSuggestion = { subject: string; description: string; theme: SubjectTheme; personalized: boolean };

const catalog = [
  { subject: 'Python programming', description: 'Write programs, solve problems and build confidence with code.', theme: 'programming' },
  { subject: 'Data science', description: 'Explore data analysis, visualization and machine learning.', theme: 'data' },
  { subject: 'Calculus', description: 'Understand functions, limits and rates of change.', theme: 'math' },
  { subject: 'Psychology', description: 'Explore how people think, learn and behave.', theme: 'psychology' },
  { subject: 'Web development', description: 'Build responsive websites and interactive applications.', theme: 'web' },
  { subject: 'SQL and databases', description: 'Design data models and write meaningful queries.', theme: 'database' },
  { subject: 'Physics', description: 'Study the principles behind motion, energy and matter.', theme: 'science' },
  { subject: 'Academic writing', description: 'Develop research, critical reading and clear argumentation.', theme: 'general' },
] as const;

export function subjectTheme(subject: string): SubjectTheme {
  const value = subject.toLowerCase();
  if (/database|\bsql\b|postgres|mongodb|data model/.test(value)) return 'database';
  if (/web|react|javascript|html|css|frontend|backend/.test(value)) return 'web';
  if (/data science|machine learning|statistics|data analy|artificial intelligence|visuali[sz]ation/.test(value)) return 'data';
  if (/math|calculus|algebra|geometry|trigonometry|probability/.test(value)) return 'math';
  if (/psychology|cogniti|behavio[u]?r|neuroscience/.test(value)) return 'psychology';
  if (/python|programming|coding|software|computer science|\bjava\b|algorithm|data structure/.test(value)) return 'programming';
  if (/physics|chemistry|biology|astronomy|science/.test(value)) return 'science';
  return 'general';
}

export function normalizeSubject(subject: string | null | undefined) {
  const value = subject?.trim() ?? '';
  return value && !value.includes('\0') && Array.from(value).length <= 160 ? value : '';
}

export function subjectSuggestions(profile: Pick<StudentProfile, 'interests' | 'learning_goals'>): SubjectSuggestion[] {
  const interests = (profile.interests ?? []).map(normalizeSubject).filter(Boolean);
  const interestsByName = new Set(interests.map(subject => subject.toLowerCase()));
  const goalTheme = subjectTheme(profile.learning_goals ?? '');
  const suggestions: SubjectSuggestion[] = [];
  const seen = new Set<string>();
  for (const subject of interests.slice(0, 4)) {
    if (seen.has(subject.toLowerCase())) continue;
    const match = catalog.find(item => item.subject.toLowerCase() === subject.toLowerCase());
    suggestions.push({ subject, description: match?.description ?? 'Explore a subject from your learning interests.', theme: match?.theme ?? subjectTheme(subject), personalized: true });
    seen.add(subject.toLowerCase());
  }
  const curated = [...catalog].sort((first, second) => Number(second.theme === goalTheme && goalTheme !== 'general') - Number(first.theme === goalTheme && goalTheme !== 'general'));
  for (const item of curated) {
    if (seen.has(item.subject.toLowerCase())) continue;
    suggestions.push({ ...item, personalized: interestsByName.has(item.subject.toLowerCase()) || (goalTheme !== 'general' && item.theme === goalTheme) });
  }
  return suggestions;
}

export const newCourseLink = (subject?: string) => subject ? `/learning/new?${new URLSearchParams({ subject })}` : '/learning/new';

export function resolvedProgress(row: LibraryCourse): CourseProgress | null {
  if (row.progress) return row.progress;
  if (!row.roadmap) return null;
  const required = row.roadmap.nodes.filter(node => node.kind === 'topic' && node.required);
  if (!required.length) return null;
  const completed = required.filter(node => node.status === 'completed').length;
  return { course_id: row.course.id, required_topics: required.length, completed_required_topics: completed, percentage: Math.round(completed / required.length * 10000) / 100 };
}

export function libraryCourseView(row: LibraryCourse) {
  return courseView(row.course, resolvedProgress(row));
}

export function recentCourseTime(row: LibraryCourse, learning: DashboardLearning | null) {
  const dates = [row.course.updated_at, ...(row.roadmap?.nodes.map(node => node.progress_updated_at) ?? []),
    ...(learning?.recent_activity.filter(item => item.course_id === row.course.id).map(item => item.occurred_at) ?? [])];
  return dates.reduce((latest, date) => date ? Math.max(latest, Date.parse(date) || 0) : latest, 0);
}

export function filterLibrary(rows: LibraryCourse[], view: LibraryView, query: string, sort: LibrarySort, learning: DashboardLearning | null) {
  const search = query.trim().toLowerCase();
  const filtered = rows.filter(row => (view === 'All' || libraryCourseView(row) === view) && `${row.course.title} ${row.course.subject}`.toLowerCase().includes(search));
  return filtered.sort((first, second) => {
    const title = first.course.title.localeCompare(second.course.title);
    if (sort === 'title') return title;
    if (sort === 'progress') return (resolvedProgress(second)?.percentage ?? -1) - (resolvedProgress(first)?.percentage ?? -1) || title;
    return recentCourseTime(second, learning) - recentCourseTime(first, learning) || title;
  });
}

export function libraryCounts(rows: LibraryCourse[]) {
  const counts: Record<LibraryView, number> = { All: rows.length, Active: 0, Completed: 0, Archived: 0 };
  rows.forEach(row => counts[libraryCourseView(row)]++);
  return counts;
}

export function completedTopics(rows: LibraryCourse[], learning: DashboardLearning | null) {
  if (learning) return learning.completed_topics;
  if (rows.some(row => !row.roadmap)) return null;
  return rows.reduce((total, row) => total + (row.roadmap?.nodes.filter(node => node.kind === 'topic' && node.status === 'completed').length ?? 0), 0);
}

export function previewTopics(row: LibraryCourse) {
  if (!row.roadmap) return [];
  const sorted = row.roadmap.nodes.filter(node => node.kind === 'topic').sort((a, b) => a.order - b.order);
  const recommended = nextTopic(row.roadmap);
  const preview = sorted.slice(0, 3);
  if (recommended && !preview.some(topic => topic.id === recommended.id)) preview[2] = recommended;
  return preview.filter(Boolean).sort((a, b) => a.order - b.order);
}

export function continueCourse(rows: LibraryCourse[], learning: DashboardLearning | null) {
  const active = filterLibrary(rows, 'Active', '', 'recent', learning);
  const withTopic = active.find(row => row.roadmap && nextTopic(row.roadmap));
  return withTopic ?? active.find(row => resolvedProgress(row) !== null) ?? active[0];
}

export function continueLink(row: LibraryCourse) {
  return courseLink(row.course.id) + (libraryCourseView(row) === 'Active' ? '?continue=1' : '');
}

export const masteryKey = (courseId: string, topicId: string) => `${courseId}/${topicId}`;

export function allMasteryTargets(rows: LibraryCourse[]) {
  return rows.flatMap(row => (row.roadmap?.nodes ?? [])
    .filter(node => node.kind === 'topic')
    .map(topic => ({ courseId: row.course.id, topic })));
}

export function remainingMasteryTargets(rows: LibraryCourse[], mastery: MasteryMap) {
  return allMasteryTargets(rows).filter(({ courseId, topic }) => mastery[masteryKey(courseId, topic.id)] === undefined);
}

export function masteryTargets(rows: LibraryCourse[], learning: DashboardLearning | null) {
  const all = allMasteryTargets(rows);
  if (all.length <= 12) return all;
  const ordered = filterLibrary(rows, 'All', '', 'recent', learning);
  const targets: { courseId: string; topic: RoadmapNode }[] = [];
  // Interleave previews so several courses can supply evidence without loading every lesson.
  const previews = ordered.map(row => ({ courseId: row.course.id, topics: previewTopics(row) }));
  for (let index = 0; index < 3; index++) {
    for (const preview of previews) {
      const topic = preview.topics[index];
      if (topic) targets.push({ courseId: preview.courseId, topic });
      if (targets.length === 12) return targets;
    }
  }
  return targets;
}
