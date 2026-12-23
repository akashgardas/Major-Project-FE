import { useId } from 'react';
import { Activity, Award, BookOpen, CalendarCheck, ClipboardCheck, FileText, Flame, Gauge, History, MessageSquare, Route, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Skeleton } from '../ui/LoadingState';
import type { DashboardActivity, DashboardPerformance, DashboardSummary } from '../../types/dashboard';
import type { DashboardLearning } from '../../types/topicLearning';
import { assessmentResultLink } from './dashboardLinks';
import { activityTimeline, practiceLink, revisionCandidates, todayQuizAction, weeklyActivity } from './dashboardData';

const percent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, style: 'percent' });
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
export const dashboardPanel = 'dash-panel min-w-0 rounded-xl border border-border-subtle bg-surface-card';
export const sectionHeading = 'font-headline-md text-xl font-bold text-text-primary';
export const dashboardAction = 'inline-flex items-center justify-center gap-2 rounded-lg bg-primary-navy px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper';
export const dashboardTextLink = 'dash-text-link font-semibold text-text-primary';

function score(value: number | null) {
  return value === null || !Number.isFinite(value) ? 'Not yet assessed' : percent.format(value / 100);
}
function days(value: number) {
  return `${value} ${value === 1 ? 'day' : 'days'}`;
}
function dateLabel(value: string, formatter: Intl.DateTimeFormat) {
  const parsed = new Date(typeof value === 'string' && value.trim() ? value : NaN);
  return Number.isFinite(parsed.getTime()) ? formatter.format(parsed) : 'Date unavailable';
}

export function DashboardPending({ label, error, retry, cards = 1 }: { label: string; error: boolean; retry: () => void; cards?: number }) {
  return error ? <div className="dash-error-state" role="alert"><p className="text-sm">Couldn’t load {label}.</p><button type="button" className={dashboardTextLink} onClick={retry} aria-label={`Retry loading ${label}`}>Retry</button></div>
    : <Skeleton label={`Loading ${label}`} cards={cards} />;
}

export function LearningStatistics({ summary }: { summary: DashboardSummary }) {
  const metrics = [
    { label: 'Completed assessments', value: summary.completed_assessments, Icon: ClipboardCheck, tone: 'blue' },
    { label: 'Average assessment score', value: score(summary.average_assessment_percentage), Icon: Gauge, tone: 'sage' },
    { label: 'Completed daily quizzes', value: summary.completed_daily_quizzes, Icon: CalendarCheck, tone: 'copper' },
    { label: 'Current daily quiz streak', value: days(summary.current_daily_quiz_streak), Icon: Flame, tone: 'terracotta' },
  ];
  return <dl className="dash-metrics">{metrics.map(({ label, value, Icon, tone }) => <div key={label} className="dash-metric" data-tone={tone}><span className="dash-icon"><Icon size={23} aria-hidden="true" /></span><div className="min-w-0"><dt className="text-sm text-text-secondary">{label}</dt><dd className={value === 'Not yet assessed' ? 'dash-metric-value dash-metric-unavailable' : 'dash-metric-value'}>{value}</dd></div></div>)}</dl>;
}

export function CourseOverview({ learning }: { learning: DashboardLearning }) {
  return <div className="dash-course-overview"><BookOpen size={19} aria-hidden="true" /><span><strong>{learning.active_course_count}</strong> active {learning.active_course_count === 1 ? 'course' : 'courses'}</span><span><strong>{learning.completed_topics}</strong> completed {learning.completed_topics === 1 ? 'topic' : 'topics'}</span><Link className={dashboardTextLink} to="/learning">View learning library</Link></div>;
}

export function ActiveChallenge({ summary }: { summary: DashboardSummary }) {
  const challenge = summary.active_challenge;
  const quiz = todayQuizAction(summary);
  if (!challenge) return <div className="dash-challenge-empty"><span className="dash-icon" data-tone="copper"><CalendarCheck size={27} aria-hidden="true" /></span><div><p className="font-semibold">{quiz ? 'Today’s quiz is complete' : 'Make daily practice a habit'}</p><p className="mt-1 text-sm text-text-secondary">Choose a subject and question goal to build a regular study rhythm.</p><div className="mt-4 flex flex-wrap gap-3"><Link className={dashboardAction} to="/daily-quizzes?new=1">Create a challenge</Link>{quiz && <Link className={dashboardTextLink} to={quiz.to}>{quiz.title}</Link>}</div></div></div>;
  const today = summary.today_daily_quiz?.challenge_id === challenge.id ? summary.today_daily_quiz : null;
  const day = Math.max(1, Math.min(challenge.duration_days, challenge.duration_days - challenge.remaining_days + 1));
  const status = today?.completed ? 'Completed today' : today ? 'Ready today' : 'Today’s status unavailable';
  return <div className="dash-challenge">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-2xl font-bold wrap-break-word">{challenge.topic}</p><p className="mt-1 text-sm text-text-secondary">Day {day} of {challenge.duration_days} · {days(challenge.remaining_days)} remaining</p></div><span className="dash-status" data-tone={today?.completed ? 'sage' : 'copper'}>{status}</span></div>
    <div className="dash-challenge-progress"><div className="flex flex-wrap justify-between gap-2 text-sm"><span>{challenge.completed_days} of {challenge.duration_days} daily quizzes completed</span><strong className="tabular-nums">{score(challenge.progress_percent)}</strong></div><div className="dash-progress mt-2" role="progressbar" aria-label="Daily challenge progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={challenge.progress_percent}><div className="dash-progress-fill" style={{ width: `${challenge.progress_percent}%` }} /></div></div>
    <div className="dash-challenge-footer"><div className="dash-streak"><span className="dash-icon" data-tone="terracotta"><Flame size={23} aria-hidden="true" /></span><div><p className="font-bold tabular-nums">{days(challenge.current_streak)}</p><p className="text-xs text-text-secondary">Challenge streak</p></div></div><Link className={dashboardAction} to={(today ? quiz?.to : undefined) ?? `/daily-quizzes?${new URLSearchParams({ challenge: challenge.id })}`}>{(today ? quiz?.title : undefined) ?? 'Open challenge'}</Link></div>
  </div>;
}

export function DailyQuizPerformance({ summary }: { summary: DashboardSummary }) {
  return <div className="dash-daily-performance"><h3 className="text-base font-semibold">Daily quiz performance</h3><dl className="dash-quiz-metrics">{[{ label: 'Overall accuracy', value: score(summary.daily_quiz_accuracy) }, { label: 'Current streak', value: days(summary.current_daily_quiz_streak) }, { label: 'Longest streak', value: days(summary.longest_daily_quiz_streak) }].map(item => <div key={item.label}><dt className="text-xs text-text-secondary">{item.label}</dt><dd className="font-bold tabular-nums">{item.value}</dd></div>)}</dl></div>;
}

function ScoreBar({ accuracy, tone = 'copper' }: { accuracy: number; tone?: string }) {
  return Number.isFinite(accuracy) ? <span aria-hidden="true" className="dash-score-track" data-tone={tone}><span style={{ width: `${Math.min(100, Math.max(0, accuracy))}%` }} /></span> : null;
}

export function AssessmentAnalytics({ performance, summary }: { performance: DashboardPerformance; summary?: DashboardSummary | null }) {
  const { assessments } = performance;
  const renderScore = (item: DashboardPerformance['assessments'][number]) => <li key={item.id} className="dash-score-row"><div className="flex flex-wrap items-baseline justify-between gap-2"><Link className={`${dashboardTextLink} wrap-break-word`} to={assessmentResultLink(item.id)}>{item.topic}</Link><strong className="tabular-nums">{score(item.accuracy)}</strong></div><ScoreBar accuracy={item.accuracy} tone="blue" /><div className="flex flex-wrap justify-between gap-1 text-xs text-text-secondary"><span>{item.correct_count}/{item.question_count} correct · <span className="capitalize">{item.difficulty}</span></span><time dateTime={item.submitted_at}>{dateLabel(item.submitted_at, date)}</time></div></li>;
  return <div className="space-y-4">
    {summary && <div className="dash-average"><span className="dash-icon" data-tone="sage"><Award size={22} aria-hidden="true" /></span><div><p className="text-sm text-text-secondary">Average assessment score</p><p className="text-xl font-bold">{score(summary.average_assessment_percentage)}</p></div></div>}
    <div><h3 className="text-base font-semibold">Recent assessment scores</h3>{!assessments.length ? <p className="mt-2 text-sm text-text-secondary">Complete an assessment to see your scores and revision topics here.</p> : <><p className="mt-1 text-xs text-text-secondary">Latest {assessments.length} submitted {assessments.length === 1 ? 'assessment' : 'assessments'}, individual scores by topic.</p><ol className="dash-score-list" aria-label="Recent assessment score chart">{assessments.slice(0, 5).map(renderScore)}</ol>{assessments.length > 5 && <details className="dash-more"><summary>Show {assessments.length - 5} more assessments</summary><ol className="dash-score-list">{assessments.slice(5).map(renderScore)}</ol></details>}</>}</div>
  </div>;
}

export function RevisionPriorities({ performance }: { performance: DashboardPerformance }) {
  const items = revisionCandidates(performance);
  const renderItem = (item: DashboardPerformance['weak_subtopics'][number]) => <li key={item.subtopic} className="dash-revision-item"><div className="flex flex-wrap items-start justify-between gap-2"><span className="font-semibold wrap-break-word">{item.subtopic}</span><span className="text-sm tabular-nums">{score(item.accuracy)}</span></div><ScoreBar accuracy={item.accuracy} tone="terracotta" /><p className="text-xs text-text-secondary">{item.correct_count}/{item.question_count} correct · {score(item.accuracy)}{item.question_count === 1 ? ' · 1-question sample' : ''}</p><Link to={practiceLink(item.subtopic)} className={`${dashboardTextLink} text-sm`}>Practise {item.subtopic}</Link></li>;
  return items.length ? <><p className="mt-2 text-sm text-text-secondary">Based on missed answers across submitted assessments. Consider the question sample size when choosing what to revise.</p><ul className="dash-revision-list">{items.slice(0, 3).map(renderItem)}</ul>{items.length > 3 && <details className="dash-more"><summary>Show {items.length - 3} more subtopics</summary><ul className="dash-revision-list">{items.slice(3).map(renderItem)}</ul></details>}</> : <div className="dash-section-empty"><Target size={28} className="text-copper" aria-hidden="true" /><p className="text-sm text-text-secondary">{performance.assessments.length ? 'Your recorded assessments have no subtopics with missed answers.' : 'Complete an assessment to discover topics worth revisiting.'}</p><Link className={dashboardTextLink} to="/quiz">Open AI Assessment</Link></div>;
}

const timelineIcons = { assessment_completed: ClipboardCheck, daily_quiz_completed: CalendarCheck, document_uploaded: FileText, tutor_conversation: MessageSquare, lesson_generated: BookOpen, topic_progress: Route, assessment_submitted: ClipboardCheck };
const timelineTones = { assessment_completed: 'blue', daily_quiz_completed: 'copper', document_uploaded: 'blue', tutor_conversation: 'sage', lesson_generated: 'sage', topic_progress: 'copper', assessment_submitted: 'blue' };

export function RecentActivity({ items, courseEvents = [] }: { items: DashboardActivity[]; courseEvents?: DashboardLearning['recent_activity'] }) {
  const timeline = activityTimeline(items, courseEvents);
  if (!timeline.length) return <div className="dash-section-empty"><History size={28} className="text-copper" aria-hidden="true" /><p className="text-sm text-text-secondary">Your completed quizzes, assessments, uploads and Tutor conversations will appear here.</p></div>;
  const renderItem = (item: typeof timeline[number]) => { const Icon = timelineIcons[item.kind]; return <li key={item.key} className="dash-timeline-item"><Link to={item.to} className="dash-timeline-link"><span className="dash-icon" data-tone={timelineTones[item.kind]}><Icon size={19} aria-hidden="true" /></span><div className="min-w-0"><p className="text-xs text-text-secondary">{item.label}</p><p className="font-semibold wrap-break-word">{item.title}</p>{item.context && <p className="text-xs text-text-secondary wrap-break-word">{item.context}</p>}<time className="text-xs text-text-secondary" dateTime={Number.isFinite(Date.parse(item.timestamp)) ? item.timestamp : undefined}>{dateLabel(item.timestamp, timestamp)}</time></div></Link></li>; };
  return <><p className="mt-1 text-xs text-text-secondary">Recent account and topic activity from your saved records.</p><ol className="dash-timeline">{timeline.slice(0, 6).map(renderItem)}</ol>{timeline.length > 6 && <details className="dash-more"><summary>Show {timeline.length - 6} more activities</summary><ol className="dash-timeline">{timeline.slice(6).map(renderItem)}</ol></details>}</>;
}

export function WeeklyActivity({ items, now }: { items: DashboardActivity[]; now?: Date }) {
  const id = useId();
  const week = weeklyActivity(items, now);
  const dated = week.filter(day => day.count > 0).length;
  const max = Math.max(1, ...week.map(day => day.count));
  return <section aria-labelledby={id} className="dash-weekly"><h3 id={id} className="flex items-center gap-2 text-base font-semibold"><Activity size={18} className="text-copper" aria-hidden="true" />Weekly activity</h3><p className="mt-1 text-xs text-text-secondary">Last seven local calendar days, from up to eight recent account events. Coverage is limited to returned records.</p>{dated < 2 ? <p className="mt-3 text-sm text-text-secondary">Activity on at least two days is needed to display a weekly view.</p> : <ol className="dash-week-chart" aria-label="Weekly recorded account events">{week.map(day => <li key={day.day}><span className="font-semibold tabular-nums">{day.count}</span><span className="dash-week-track" aria-hidden="true"><span style={{ height: `${day.count / max * 100}%` }} /></span><time dateTime={day.day} title={day.date.toLocaleDateString()} className="text-xs text-text-secondary">{day.label}</time><span className="sr-only">{day.count} returned events on {day.day}</span></li>)}</ol>}</section>;
}
