import { BookOpen, CalendarDays, CheckCircle, Flame, Target, Trophy, Search } from 'lucide-react';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { DashboardSummary } from '../../types/dashboard';
import type { Challenge, ChallengeDetail } from '../../types/dailyQuiz';
import { defaultChallengeTimezone } from '../../types/dailyQuiz';
import { SubjectVisual } from '../learning/CourseLibrary';
import { subjectTheme } from '../learning/library';
import { displayDate, todayInZone } from './dates';
import { filterChallenges, recentScores } from './practiceData';
import { input, panel, secondary } from './styles';

export function PracticeRing({ value, label, detail }: { value: number; label: string; detail: string }) {
  return <div className="practice-ring" role="img" aria-label={label} style={{ '--practice-value': Math.max(0, Math.min(100, value)) } as CSSProperties}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" className="practice-ring-track" /><circle cx="60" cy="60" r="51" pathLength="100" className="practice-ring-fill" /></svg>
    <div><strong>{value}%</strong><span>{detail}</span></div>
  </div>;
}

export function PracticeBanner({ summary, active, selected }: { summary: DashboardSummary | null; active: Challenge | null; selected?: Challenge }) {
  const zone = active?.timezone ?? selected?.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || defaultChallengeTimezone);
  const streak = summary?.current_daily_quiz_streak ?? active?.current_streak;
  return <header className="practice-banner">
    <div><p className="practice-date"><CalendarDays size={16} />{displayDate(todayInZone(zone), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
      <h1 className="font-headline-xl text-3xl font-bold mt-2">Daily Quizzes</h1>
      <p className="mt-2 max-w-xl">Build understanding, one focused practice session at a time.</p>
    </div>
    <div className="practice-banner-streak"><Flame size={42} strokeWidth={1.5} /><div><strong>{streak === undefined ? '—' : streak}</strong><span>{summary ? 'Current quiz streak' : active ? 'Challenge streak' : 'Current quiz streak'}</span></div><BookOpen className="practice-banner-book" size={84} strokeWidth={1} aria-hidden="true" /></div>
  </header>;
}

export function PracticeMetrics({ summary, challenge }: { summary: DashboardSummary | null; challenge?: Challenge }) {
  const metrics = [
    { label: 'Current streak', value: summary?.current_daily_quiz_streak ?? challenge?.current_streak, unit: ' days', Icon: Flame, tone: 'copper' },
    { label: 'Longest streak', value: summary?.longest_daily_quiz_streak ?? challenge?.longest_streak, unit: ' days', Icon: Trophy, tone: 'amber' },
    { label: 'Quiz accuracy', value: summary ? summary.daily_quiz_accuracy : challenge?.accuracy, unit: '%', Icon: Target, tone: 'blue' },
    { label: 'Completed quizzes', value: summary?.completed_daily_quizzes ?? challenge?.completed_days, unit: '', Icon: CheckCircle, tone: 'sage' },
  ];
  return <section aria-label="Quiz statistics"><div className="practice-section-title"><h2>Practice overview</h2><span>{summary ? 'All-time quiz statistics' : challenge ? 'Selected challenge statistics' : 'Statistics unavailable'}</span></div><div className="practice-metrics">
    {metrics.map(({ label, value, unit, Icon, tone }) => <div className="practice-metric" key={label}><span className="practice-icon" data-tone={tone}><Icon size={22} /></span><div><span>{label}</span><strong>{value == null ? '—' : value}{value == null ? '' : unit}</strong></div></div>)}
  </div></section>;
}

export function PracticeInsights({ challenge, onReview, busy }: { challenge: ChallengeDetail; onReview: (id: string) => void; busy: boolean }) {
  const scores = recentScores(challenge.quizzes);
  return <section className={panel}><h3 className="font-headline-sm text-xl font-bold">Performance insights</h3><p className="text-sm text-text-secondary mt-1">Recent submitted quizzes in this challenge</p>
    <div className="practice-insight-stats"><div><span>Challenge accuracy</span><strong>{challenge.accuracy === null ? '—' : challenge.accuracy + '%'}</strong></div><div><span>Current / longest streak</span><strong>{challenge.current_streak} / {challenge.longest_streak} days</strong></div></div>
    {!scores.length ? <div className="practice-empty"><Target size={28} /><p>Complete a daily quiz to see your scores and difficulty history here.</p></div> : <div className="practice-score-list">{scores.map(quiz => <button key={quiz.id} type="button" disabled={busy} onClick={() => onReview(quiz.id)} className="practice-score-row" aria-label={displayDate(quiz.quiz_date) + ', ' + quiz.accuracy + '% accuracy, ' + quiz.difficulty + '. Review results'}><span>{displayDate(quiz.quiz_date, { month: 'short', day: 'numeric' })}</span><span className="practice-track"><span style={{ width: quiz.accuracy + '%' }} /></span><strong>{quiz.accuracy}%</strong><span className="practice-difficulty" data-level={quiz.difficulty}>{quiz.difficulty}</span></button>)}</div>}
    {scores.length > 0 && <p className="text-xs text-text-secondary mt-3">Last {scores.length} scored {scores.length === 1 ? 'quiz' : 'quizzes'} · Difficulty recorded for each quiz</p>}
  </section>;
}

export function PracticeHistory({ history, selected, busy, hasMore, onSelect, onMore }: { history: Challenge[]; selected?: string; busy: boolean; hasMore: boolean; onSelect: (id: string) => void; onMore: () => void }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const filtered = filterChallenges(history, search, status);
  return <section className={panel}><div className="practice-section-title"><h2>Challenge history</h2><span>{history.length} loaded{hasMore ? ' · more available' : ''}</span></div>
    {history.length > 0 && <div className="practice-history-filters"><label className="practice-search"><Search size={18} /><input className={input} aria-label="Search challenges" placeholder="Search by topic" value={search} onChange={event => setSearch(event.target.value)} /></label><select className={input} aria-label="Filter challenge status" value={status} onChange={event => setStatus(event.target.value)}>{['all', 'active', 'completed', 'expired', 'cancelled'].map(value => <option key={value} value={value}>{value === 'all' ? 'All statuses' : value[0].toUpperCase() + value.slice(1)}</option>)}</select></div>}
    {!filtered.length ? <div className="practice-empty"><BookOpen size={28} /><p>{history.length ? 'No loaded challenges match these filters.' : 'Your first challenge will appear here once you start practicing.'}</p></div> : <div className="practice-history-grid">{filtered.map(item => <article className="practice-history-card" key={item.id} data-selected={item.id === selected}>
      <div className="flex gap-3 items-start"><SubjectVisual theme={subjectTheme(item.topic)} /><div className="min-w-0 flex-1"><h3 className="font-bold wrap-break-word">{item.topic}</h3><p className="text-xs text-text-secondary">{displayDate(item.starts_on)}</p></div><span className="practice-status" data-status={item.status}>{item.status}</span></div>
      <div className="practice-track mt-4"><span style={{ width: item.progress_percent + '%' }} /></div><p className="text-sm mt-2 text-text-secondary">{item.completed_days}/{item.duration_days} quizzes completed</p>
      <button type="button" className={secondary + ' mt-3 w-full'} disabled={busy} onClick={() => onSelect(item.id)}>{item.status === 'active' ? 'Open challenge' : 'View challenge & results'}</button>
    </article>)}</div>}
    {hasMore && <button className={secondary + ' mt-4'} type="button" disabled={busy} onClick={onMore}>Load older challenges</button>}
  </section>;
}
