import { useState } from 'react';
import { challengeDurations } from '../../types/dailyQuiz';
import type { ChallengeDetail, CreateChallenge } from '../../types/dailyQuiz';
import { addDays, daysBetween, displayDate, todayInZone } from './dates';
import { input, panel, primary, secondary } from './styles';

const legends = {
  Completed: 'border-success-text/40 bg-success-container text-success-text',
  Missed: 'border-error/40 bg-error-container text-error',
  Today: 'border-copper bg-copper/10 text-text-primary',
  Upcoming: 'border-border-subtle bg-surface-card text-text-secondary',
  'Outside schedule': 'border-dashed border-border-subtle text-text-secondary',
  'No record': 'border-border-subtle bg-surface-subtle text-text-secondary',
};
type DayStatus = keyof typeof legends;

function Calendar({ challenge, today, busy, onReview }: {
  challenge: ChallengeDetail; today: string; busy: boolean; onReview: (id: string) => void;
}) {
  const firstMonth = challenge.starts_on.slice(0, 7);
  const lastMonth = challenge.ends_on.slice(0, 7);
  const visibleDay = today < challenge.starts_on ? challenge.starts_on
    : today > challenge.ends_on ? challenge.ends_on : today;
  const [chosenMonth, setChosenMonth] = useState<string>();
  const month = chosenMonth && chosenMonth >= firstMonth && chosenMonth <= lastMonth ? chosenMonth : visibleDay.slice(0, 7);
  const first = `${month}-01`;
  const date = new Date(first);
  const shiftMonth = (amount: number) =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1)).toISOString().slice(0, 7);
  const daysInMonth = daysBetween(first, `${shiftMonth(1)}-01`);
  const byDate = new Map(challenge.quizzes.map(quiz => [quiz.quiz_date, quiz]));
  const intervals = challenge.scheduled_intervals;
  const firstKnownDate = intervals[0]?.starts_on;
  const knownDays = intervals.reduce((sum, interval) => sum + daysBetween(interval.starts_on, interval.ends_on) + 1, 0);
  const hasUnknownHistory = knownDays < challenge.duration_days;
  const spansGap = daysBetween(challenge.starts_on, challenge.ends_on) + 1 > challenge.duration_days;

  function status(day: string): DayStatus {
    const quiz = byDate.get(day);
    if (quiz?.status === 'submitted') return 'Completed';
    if (quiz?.status === 'missed') return 'Missed';
    if (challenge.status === 'cancelled' && challenge.closed_on && day >= challenge.closed_on) return 'No record';
    const scheduled = intervals.some(interval => day >= interval.starts_on && day <= interval.ends_on);
    if (!scheduled) {
      return hasUnknownHistory && (!firstKnownDate || day < firstKnownDate) ? 'No record' : 'Outside schedule';
    }
    if (challenge.status === 'active' && day === today) return 'Today';
    if (day > today) return 'Upcoming';
    return 'Missed';
  }

  return (
    <section className={panel} aria-label="Daily progress calendar">
      <div className="mb-4 flex flex-wrap justify-between gap-3">
        <div>
          <h3 className="font-headline-sm text-lg font-bold">Daily progress</h3>
          <p className="text-sm text-text-secondary">{displayDate(first, { month: 'long', year: 'numeric' })}</p>
        </div>
        <div className="flex gap-2">
          {([-1, 1] as const).map(direction => (
            <button key={direction} type="button" className={`${secondary} px-2 py-1`}
              onClick={() => setChosenMonth(shiftMonth(direction))}
              disabled={direction === -1 ? month <= firstMonth : month >= lastMonth}
              aria-label={direction === -1 ? 'Previous month' : 'Next month'}>
              <span className="material-symbols-outlined" aria-hidden="true">{direction === -1 ? 'chevron_left' : 'chevron_right'}</span>
            </button>
          ))}
        </div>
      </div>
      <ol className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {Array.from({ length: 7 }, (_, index) => (
          <li key={`weekday-${index}`} className="mb-1 text-xs text-text-secondary">
            {displayDate(addDays('2024-01-07', index), { weekday: 'short' })}
          </li>
        ))}
        {Array.from({ length: date.getUTCDay() }, (_, index) => <li key={`pad-${index}`} aria-hidden="true" />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = addDays(first, index);
          if (day < challenge.starts_on || day > challenge.ends_on) return <li key={day} aria-hidden="true" />;
          const state = status(day);
          const quiz = byDate.get(day);
          const label = `${displayDate(day)}, ${state}`;
          const marker = state === 'Missed' ? 'close' : state === 'Today' ? 'today' : null;
          const className = `relative flex min-h-9 w-full flex-col items-center justify-center gap-px rounded-md border py-1 text-xs leading-none font-semibold sm:text-sm ${legends[state]}`;
          return (
            <li key={day}>
              {quiz?.status === 'submitted' ? (
                <button type="button" className={`${className} hover:underline disabled:opacity-50`} disabled={busy}
                  onClick={() => onReview(quiz.id)} aria-label={`${label}. Review results`} aria-current={day === today ? 'date' : undefined}>
                  {index + 1}
                  <span aria-hidden="true" className="material-symbols-outlined text-[12px]">check</span>
                </button>
              ) : (
                <time dateTime={day} aria-label={label} aria-current={day === today ? 'date' : undefined} className={className}>
                  {index + 1}
                  {marker && <span aria-hidden="true" className="material-symbols-outlined text-[12px]">{marker}</span>}
                </time>
              )}
            </li>
          );
        })}
      </ol>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-text-secondary">
        {(Object.keys(legends) as DayStatus[]).filter(label =>
          (label !== 'No record' || hasUnknownHistory || challenge.status === 'cancelled')
          && (label !== 'Outside schedule' || spansGap)
        ).map(label => (
          <li key={label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-3 rounded-sm border ${legends[label]}`} />{label}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChallengeDashboard({ challenge, hasOtherActive, busy, onToday, onReview, onExtend, onCancel }: {
  challenge: ChallengeDetail; hasOtherActive: boolean; busy: boolean;
  onToday: () => void; onReview: (id: string) => void;
  onExtend: (duration: CreateChallenge['duration_days']) => void; onCancel: () => void;
}) {
  const [extension, setExtension] = useState<CreateChallenge['duration_days']>(7);
  const today = todayInZone(challenge.timezone);
  const active = challenge.status === 'active';
  const quiz = challenge.quizzes.find(item => item.quiz_date === today);
  const completedToday = quiz?.status === 'submitted';
  const canExtend = !hasOtherActive && challenge.status !== 'cancelled';
  const canAttempt = active && today >= challenge.starts_on && today <= challenge.ends_on;
  const currentDay = Math.max(1, Math.min(challenge.duration_days, challenge.duration_days - challenge.remaining_days + 1));

  return (
    <>
      <section className={`${panel} border-l-4 border-l-primary-navy`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-headline-lg text-2xl font-bold wrap-break-word">{challenge.topic}</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {active ? `Day ${currentDay} of ${challenge.duration_days} · ${challenge.remaining_days} remaining`
                : <><span className="capitalize">{challenge.status}</span> · {challenge.duration_days} planned days</>}
              {' · '}{challenge.questions_per_day} questions per day
            </p>
          </div>
          {canAttempt && <button type="button" className={primary} disabled={busy}
            onClick={() => completedToday ? onReview(quiz.id) : onToday()}>
            {completedToday ? 'Review today’s results' : quiz ? 'Continue today’s quiz' : 'Start today’s quiz'}
          </button>}
        </div>
        {active && challenge.remaining_days <= 2 && (
          <p className="mt-4 rounded-lg border border-copper/40 bg-copper/5 p-3 text-sm">
            {challenge.remaining_days === 2 ? 'Your challenge ends in two days.' : 'Today is the final day of your challenge.'}
          </p>
        )}
        {active && <p className="mt-3 text-sm text-text-secondary">
          {completedToday ? 'Today’s quiz is complete.' : canAttempt ? 'Today’s quiz is available.' : 'Refresh to check challenge availability.'}
        </p>}
        {!active && (
          <p className="mt-3 text-sm text-text-secondary">
            {challenge.completed_days} of {challenge.duration_days} scheduled quizzes completed
            {challenge.closed_on && ` · Closed ${displayDate(challenge.closed_on)}`}
          </p>
        )}
        <div className="mt-5">
          <p className="mb-2 text-sm font-semibold">{challenge.progress_percent}% complete</p>
          <div role="progressbar" aria-label="Challenge completion" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={challenge.progress_percent} className="h-2 overflow-hidden rounded-full bg-surface-subtle">
            <div className="h-full bg-copper" style={{ width: `${challenge.progress_percent}%` }} />
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
          <div><dt className="text-text-secondary">Current streak</dt><dd className="font-bold">{challenge.current_streak} days</dd></div>
          <div><dt className="text-text-secondary">Longest streak</dt><dd className="font-bold">{challenge.longest_streak} days</dd></div>
          <div><dt className="text-text-secondary">Overall accuracy</dt><dd className="font-bold">{challenge.accuracy === null ? '—' : `${challenge.accuracy}%`}</dd></div>
        </dl>
      </section>
      <Calendar challenge={challenge} today={today} busy={busy} onReview={onReview} />
      {(canExtend || active) && (
        <section className={`${panel} flex flex-wrap items-end justify-between gap-4`}>
          {canExtend && (
            <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
              event.preventDefault();
              onExtend(extension);
            }}>
              <label className="text-sm font-semibold">
                Additional days
                <select className={input} disabled={busy} value={extension}
                  onChange={event => setExtension(Number(event.target.value) as typeof extension)}>
                  {challengeDurations.map(duration => <option key={duration} value={duration}>{duration} days</option>)}
                </select>
              </label>
              <button type="submit" className={secondary} disabled={busy}>Extend challenge</button>
            </form>
          )}
          {active && <button type="button" className={`${secondary} text-error`} disabled={busy} onClick={onCancel}>Cancel challenge</button>}
        </section>
      )}
    </>
  );
}
