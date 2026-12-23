import { useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowRight, BookOpen, Brain, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Gauge, Layers, Search, Target, TrendingUp, Trophy } from 'lucide-react';
import { assessmentDifficulties, assessmentQuestionCounts } from '../../types/assessment';
import type { AssessmentDifficulty, AssessmentQuestionCount, AssessmentSummary, GenerateAssessmentRequest } from '../../types/assessment';
import type { DashboardPerformance } from '../../types/dashboard';
import { Skeleton } from '../ui/LoadingState';
import { assessmentPanel, assessmentPrimary, assessmentSecondary } from './styles';

const levels = {
  easy: { Icon: BookOpen, description: 'Build confidence with core concepts.', tone: 'sage' },
  medium: { Icon: Layers, description: 'Apply and connect your knowledge.', tone: 'amber' },
  hard: { Icon: Brain, description: 'Challenge deeper understanding.', tone: 'terracotta' },
} as const;
const presets = [
  { label: 'Quick check', difficulty: 'easy', question_count: 5 },
  { label: 'Focused practice', difficulty: 'medium', question_count: 10 },
  { label: 'Deep challenge', difficulty: 'hard', question_count: 20 },
] as const;
const formatScore = (value: number) => `${Number(value.toFixed(1))}%`;

export function DifficultyLabel({ difficulty }: { difficulty: AssessmentDifficulty }) {
  return <span className="assessment-tone assessment-difficulty capitalize" data-tone={levels[difficulty].tone}>{difficulty}</span>;
}

export function AssessmentBanner() {
  return <header className="assessment-banner">
    <div className="min-w-0 space-y-2">
      <h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">AI Assessment</h1>
      <p className="max-w-xl text-base leading-relaxed text-[#dbe6ea]">Test your understanding, discover what needs practice, and review every answer at your own pace.</p>
    </div>
    <div className="assessment-banner-illustration" aria-hidden="true">
      <ClipboardCheck size={62} strokeWidth={1.35} />
      <div className="assessment-banner-small"><Target size={24} strokeWidth={1.7} /></div>
    </div>
  </header>;
}

export function AssessmentStatistics({ history, loading, error }: { history: AssessmentSummary[]; loading: boolean; error: string }) {
  const scores = history.filter(item => item.status === 'submitted' && item.accuracy !== null).map(item => item.accuracy!);
  const metrics = [
    { label: 'Completed assessments', value: history.filter(item => item.status === 'submitted').length.toString(), Icon: ClipboardCheck, tone: 'sage' },
    { label: 'Average score', value: scores.length ? formatScore(scores.reduce((sum, score) => sum + score, 0) / scores.length) : '—', Icon: Gauge, tone: 'amber' },
    { label: 'Highest score', value: scores.length ? formatScore(scores.reduce((highest, score) => Math.max(highest, score), 0)) : '—', Icon: Trophy, tone: 'terracotta' },
  ];
  if (loading) return <Skeleton label="Loading assessment statistics" cards={3} />;
  if (error) return <p className="rounded-xl border border-border-subtle bg-surface-card p-4 text-sm text-text-secondary">Assessment statistics are temporarily unavailable. Retry history below.</p>;
  return <section aria-label="Assessment statistics across all saved assessments" className="assessment-metrics">
    {metrics.map(({ label, value, Icon, tone }) => <div key={label} className="assessment-metric">
      <span className="assessment-tone assessment-icon" data-tone={tone}><Icon size={22} aria-hidden="true" /></span>
      <div className="min-w-0"><p className="text-sm text-text-secondary">{label}</p><p className="font-headline-md text-2xl font-bold tabular-nums">{value}</p></div>
    </div>)}
  </section>;
}

type Suggestion = { topic: string; source: string };
export function AssessmentConfiguration({ topic, difficulty, count, onTopic, onDifficulty, onCount, suggestions, busy, onSubmit }: {
  topic: string; difficulty: AssessmentDifficulty; count: AssessmentQuestionCount;
  onTopic: (value: string) => void; onDifficulty: (value: AssessmentDifficulty) => void; onCount: (value: AssessmentQuestionCount) => void;
  suggestions: Suggestion[]; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <form id="assessment-configuration" onSubmit={onSubmit} className={`${assessmentPanel} assessment-configuration`}>
    <div className="mb-6"><h2 className="font-headline-md text-2xl font-bold">Configure assessment</h2><p className="mt-1 text-sm text-text-secondary">Choose what you want to practise and how far to challenge yourself.</p></div>
    <fieldset disabled={busy} className="space-y-7">
      <div>
        <label htmlFor="assessment-topic" className="block font-semibold">Educational topic</label>
        <div className="assessment-topic-input mt-2"><Search size={19} aria-hidden="true" /><input id="assessment-topic" value={topic} onChange={event => onTopic(event.target.value)} placeholder="e.g. Data structures, Photosynthesis" maxLength={300} required /></div>
        {suggestions.length > 0 && <div className="mt-4 space-y-2"><p className="text-sm text-text-secondary">Suggested from your learning activity</p><div className="flex flex-wrap gap-2">
          {suggestions.map(item => <button key={item.topic} type="button" title={item.source} aria-label={`${item.topic}, ${item.source}`} onClick={() => onTopic(item.topic)} className="assessment-suggestion">{item.topic}<span className="text-xs text-text-secondary">{item.source}</span></button>)}
        </div></div>}
      </div>
      <fieldset><legend className="mb-3 font-semibold">Difficulty</legend><div className="assessment-levels">
        {assessmentDifficulties.map(level => { const { Icon, description, tone } = levels[level]; return <label key={level} className="assessment-level" data-selected={difficulty === level}>
          <input type="radio" name="difficulty" className="sr-only" checked={difficulty === level} onChange={() => onDifficulty(level)} />
          <div className="flex items-center justify-between gap-2"><span className="assessment-tone assessment-icon" data-tone={tone}><Icon size={22} aria-hidden="true" /></span><span className="assessment-radio" aria-hidden="true">{difficulty === level && <Check size={14} />}</span></div>
          <span className="mt-3 block font-bold capitalize">{level}</span><span className="mt-1 block text-sm text-text-secondary">{description}</span>
        </label>; })}
      </div></fieldset>
      <fieldset><legend className="mb-3 font-semibold">Question count</legend><div className="assessment-segments">
        {assessmentQuestionCounts.map(value => <label key={value} data-selected={count === value}><input className="sr-only" type="radio" name="question-count" checked={count === value} onChange={() => onCount(value)} /><span className="text-lg font-bold">{value}</span><span className="text-xs">questions</span></label>)}
      </div></fieldset>
      <div className="border-t border-border-subtle pt-5"><p className="mb-3 text-sm font-semibold">Quick presets</p><div className="flex flex-wrap gap-2">
        {presets.map(preset => <button key={preset.label} type="button" aria-pressed={difficulty === preset.difficulty && count === preset.question_count} className="assessment-preset" onClick={() => { onDifficulty(preset.difficulty); onCount(preset.question_count); }}><span className="font-semibold">{preset.label}</span><span className="text-xs text-text-secondary capitalize">{preset.difficulty} · {preset.question_count} questions</span></button>)}
      </div></div>
      <div className="assessment-config-footer"><div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary"><Clock size={16} aria-hidden="true" />{count} questions · <span className="capitalize">{difficulty}</span></div><button type="submit" disabled={!topic.trim() || busy} className={`${assessmentPrimary} assessment-generate`}>Generate Assessment <ArrowRight size={19} aria-hidden="true" /></button></div>
    </fieldset>
  </form>;
}

export function AssessmentInsights({ history, loading, error, performance, performanceLoading, performanceError, retryPerformance, onTopic }: {
  history: AssessmentSummary[]; loading: boolean; error: string; performance: DashboardPerformance | null;
  performanceLoading: boolean; performanceError: boolean; retryPerformance: () => void; onTopic: (value: string) => void;
}) {
  const recent = history.filter(item => item.status === 'submitted' && item.accuracy !== null && item.submitted_at)
    .sort((first, second) => first.submitted_at!.localeCompare(second.submitted_at!)).slice(-8);
  return <div className="assessment-insights space-y-5">
    <section className={assessmentPanel}><div className="flex items-center gap-2"><TrendingUp className="text-copper" size={22} aria-hidden="true" /><h2 className="font-headline-sm text-xl font-bold">Performance trend</h2></div>
      {loading ? <Skeleton label="Loading performance trend" /> : error ? <p className="mt-3 text-sm text-text-secondary">Performance unavailable.</p> : recent.length < 2 ? <div className="assessment-empty mt-4"><Activity size={28} aria-hidden="true" /><p className="font-semibold">{recent.length ? 'One completed assessment' : 'Start tracking your progress'}</p>{recent.length === 1 && <p className="text-xl font-bold">{formatScore(recent[0].accuracy!)}</p>}<p className="text-sm text-text-secondary">Complete {recent.length ? 'another assessment' : 'at least two assessments'} to see how your scores change.</p></div> : <>
        <p className="mt-2 text-sm text-text-secondary">Latest {recent.length} completed assessments · oldest to newest</p>
        <ol className="assessment-trend mt-5" aria-label="Assessment score trend">{recent.map(item => <li key={item.id} title={`${item.topic} · ${formatScore(item.accuracy!)}`}><span className="assessment-trend-value">{formatScore(item.accuracy!)}</span><div className="assessment-trend-track"><div style={{ height: `${item.accuracy}%` }} /></div><time className="text-xs text-text-secondary" dateTime={item.submitted_at!}>{new Date(item.submitted_at!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time><span className="sr-only">{item.topic}</span></li>)}</ol>
      </>}
    </section>
    <section className={assessmentPanel}><div className="flex items-center gap-2"><Target size={22} className="text-copper" aria-hidden="true" /><h2 className="font-headline-sm text-xl font-bold">Revision priorities</h2></div>
      {performanceLoading ? <Skeleton label="Loading revision priorities" /> : performanceError ? <div className="mt-3"><p className="text-sm text-text-secondary">Revision priorities are unavailable.</p><button type="button" className={`${assessmentSecondary} mt-3`} onClick={retryPerformance}>Retry</button></div> : !performance?.weak_subtopics.length ? <p className="mt-3 text-sm text-text-secondary">{recent.length || error ? 'No weak subtopics are recorded in your submitted assessments.' : 'Review recommendations will appear after you submit an assessment.'}</p> : <><p className="mt-2 text-sm text-text-secondary">Lowest cumulative accuracy across submitted assessments</p><ul className="mt-4 space-y-4">{performance.weak_subtopics.slice(0, 4).map(item => <li key={item.subtopic} className="space-y-2"><div className="flex flex-wrap items-baseline justify-between gap-2"><button type="button" onClick={() => onTopic(item.subtopic)} className="min-w-0 text-left font-semibold wrap-break-word hover:underline">{item.subtopic}</button><span className="text-sm tabular-nums text-text-secondary">{formatScore(item.accuracy)}</span></div><div role="progressbar" aria-label={`${item.subtopic} accuracy`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.accuracy} className="assessment-progress"><div className="assessment-progress-weak" style={{ width: `${item.accuracy}%` }} /></div><p className="text-xs text-text-secondary">{item.correct_count}/{item.question_count} correct · select to practise</p></li>)}</ul></>}
    </section>
  </div>;
}

export function AssessmentHistory({ history, loading, error, busy, onRetry, onOpen, onRetake }: {
  history: AssessmentSummary[]; loading: boolean; error: string; busy: boolean;
  onRetry: () => void; onOpen: (item: AssessmentSummary) => void; onRetake: (item: GenerateAssessmentRequest) => void;
}) {
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const filtered = history.filter(item => item.topic.toLowerCase().includes(search.trim().toLowerCase()) && (difficulty === 'all' || item.difficulty === difficulty) && (status === 'all' || item.status === status));
  const pageSize = 8;
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  return <section className={`${assessmentPanel} assessment-history`} aria-labelledby="assessment-history-heading" aria-busy={loading}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="assessment-history-heading" className="font-headline-md text-2xl font-bold">Assessment history</h2><p className="mt-1 text-sm text-text-secondary">Review your previous attempts or practise a topic again.</p></div>{!loading && !error && <span className="text-sm text-text-secondary">{history.length} saved {history.length === 1 ? 'assessment' : 'assessments'}</span>}</div>
    {loading ? <Skeleton label="Loading assessment history" cards={2} /> : error ? <div className="mt-5"><p role="alert" className="text-sm text-error">{error}</p><button type="button" className={`${assessmentSecondary} mt-3`} onClick={onRetry}>Retry</button></div> : <>
      <div className="assessment-history-filters mt-5"><label className="assessment-topic-input"><Search size={18} aria-hidden="true" /><input aria-label="Search assessment history" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} placeholder="Search topics" /></label><select aria-label="Filter by difficulty" value={difficulty} onChange={event => { setDifficulty(event.target.value); setPage(0); }}><option value="all">All difficulties</option>{assessmentDifficulties.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}</select><select aria-label="Filter by status" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}><option value="all">All statuses</option><option value="submitted">Completed</option><option value="pending">In progress</option></select></div>
      {!filtered.length ? <div className="assessment-empty mt-5"><ClipboardCheck size={30} aria-hidden="true" /><p className="font-semibold">{history.length ? 'No matching assessments' : 'Your assessment history is empty'}</p><p className="text-sm text-text-secondary">{history.length ? 'Try changing your filters or search.' : 'Generate an assessment to start building your learning record.'}</p></div> : <ul className="mt-4 divide-y divide-border-subtle">{filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(item => <li key={item.id} className="assessment-history-row">
        <div className="min-w-0"><p className="font-semibold wrap-break-word">{item.topic}</p><div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-text-secondary"><DifficultyLabel difficulty={item.difficulty} /><span>{item.question_count} questions</span><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></div></div>
        <div className="min-w-0">{item.status === 'submitted' && item.accuracy !== null ? <><p className="mb-1 flex justify-between gap-2 text-sm"><span className="text-text-secondary">Score</span><strong>{formatScore(item.accuracy)}</strong></p><div role="progressbar" aria-label={`${item.topic} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.accuracy} className="assessment-progress"><div style={{ width: `${item.accuracy}%` }} /></div></> : <span className="text-sm text-text-secondary">{item.status === 'pending' ? 'In progress' : 'Score unavailable'}</span>}</div>
        <div className="flex flex-wrap gap-2 sm:justify-end">{item.status === 'submitted' && <button type="button" disabled={busy} className={assessmentSecondary} onClick={() => onRetake(item)}>Retake</button>}<button type="button" disabled={busy} aria-label={`${item.status === 'submitted' ? 'View results for' : 'Continue'} ${item.topic}`} className={assessmentPrimary} onClick={() => onOpen(item)}>{item.status === 'submitted' ? 'View results' : 'Continue'}</button></div>
      </li>)}</ul>}
      {filtered.length > pageSize && <nav aria-label="History pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4"><p className="text-sm text-text-secondary">{currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, filtered.length)} of {filtered.length}</p><div className="flex gap-2"><button className={assessmentSecondary} type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} />Newer</button><button className={assessmentSecondary} type="button" disabled={currentPage >= lastPage} onClick={() => setPage(currentPage + 1)}>Older<ChevronRight size={16} /></button></div></nav>}
    </>}
  </section>;
}
