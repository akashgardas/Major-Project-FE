import { Link } from 'react-router-dom';
import type { DashboardActivity, DashboardPerformance, DashboardSummary } from '../../types/dashboard';
import { activityLabels, activityLink, assessmentResultLink, dailyQuizLink } from './dashboardLinks';

const percent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, style: 'percent' });
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
export const dashboardPanel = 'min-w-0 rounded-xl border border-border-subtle bg-surface-card p-5 sm:p-6';
export const sectionHeading = 'font-headline-md text-xl font-bold text-text-primary';
const action = 'inline-flex items-center rounded-lg bg-primary-navy px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-navy/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper';
const textLink = 'font-semibold text-text-primary underline decoration-copper/50 underline-offset-4 hover:decoration-copper';

function score(value: number | null) {
  return value === null ? 'Not yet assessed' : percent.format(value / 100);
}

function days(value: number) {
  return `${value} ${value === 1 ? 'day' : 'days'}`;
}

export function DashboardPending({ label, error, retry }: { label: string; error: boolean; retry: () => void }) {
  return error ? (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <p className="text-sm text-text-secondary" role="alert">Couldn’t load {label}.</p>
      <button type="button" className={textLink} onClick={retry} aria-label={`Retry loading ${label}`}>Retry</button>
    </div>
  ) : <p className="mt-3 text-sm text-text-secondary" role="status">Loading {label}…</p>;
}

export function LearningStatistics({ summary }: { summary: DashboardSummary }) {
  const metrics = [
    { label: 'Completed assessments', value: summary.completed_assessments },
    { label: 'Average assessment score', value: score(summary.average_assessment_percentage) },
    { label: 'Completed daily quizzes', value: summary.completed_daily_quizzes },
    { label: 'Current daily quiz streak', value: days(summary.current_daily_quiz_streak) },
    { label: 'Uploaded study documents', value: summary.uploaded_documents },
    { label: 'AI Tutor conversations', value: summary.tutor_conversations },
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-border-subtle pt-4 sm:grid-cols-3 xl:grid-cols-6">
      {metrics.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-text-secondary">{label}</dt>
          <dd className={`mt-0.5 font-semibold tabular-nums ${value === 'Not yet assessed' ? 'text-sm' : 'text-xl'}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ActiveChallenge({ summary }: { summary: DashboardSummary }) {
  const challenge = summary.active_challenge;
  if (!challenge) {
    const completedToday = summary.today_daily_quiz?.completed ? summary.today_daily_quiz : null;
    return (
      <>
        <p className="mt-2 text-sm text-text-secondary">Pick a topic and set a daily question goal.</p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Link className={action} to="/daily-quizzes?new=1">Create a challenge</Link>
          {completedToday?.quiz_id && (
            <Link className={textLink} to={dailyQuizLink(completedToday.challenge_id, { quiz: completedToday.quiz_id })}>
              Review today’s results
            </Link>
          )}
        </div>
      </>
    );
  }

  const today = summary.today_daily_quiz?.challenge_id === challenge.id ? summary.today_daily_quiz : null;
  const currentDay = Math.max(1, Math.min(challenge.duration_days, challenge.duration_days - challenge.remaining_days + 1));
  const status = today?.completed ? 'Completed today' : today ? 'Ready today' : 'Today’s status unavailable';
  const progress = score(challenge.progress_percent);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="wrap-break-word font-headline-sm text-2xl font-bold">{challenge.topic}</p>
          <p className="mt-1 text-sm text-text-secondary">Day {currentDay} of {challenge.duration_days} · {days(challenge.remaining_days)} remaining</p>
        </div>
        <span className="rounded-md border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-semibold">{status}</span>
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-1 text-sm">
        <span>{challenge.completed_days} of {challenge.duration_days} daily quizzes completed</span>
        <span className="font-semibold tabular-nums">{progress}</span>
      </div>
      <div role="progressbar" aria-label="Daily challenge progress" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={challenge.progress_percent} className="mt-2 h-2 overflow-hidden rounded-full bg-surface-subtle">
        <div className="h-full rounded-full bg-copper" style={{ width: `${challenge.progress_percent}%` }} />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        {today?.completed && today.quiz_id ? (
          <Link className={action} to={dailyQuizLink(challenge.id, { quiz: today.quiz_id })}>Review today’s results</Link>
        ) : today && !today.completed ? (
          <Link className={action} to={dailyQuizLink(challenge.id, { today: '1' })}>
            {today.quiz_id ? 'Continue today’s quiz' : 'Start today’s quiz'}
          </Link>
        ) : (
          <Link className={action} to={`/daily-quizzes?${new URLSearchParams({ challenge: challenge.id })}`}>Open challenge</Link>
        )}
        <span className="text-sm text-text-secondary">Challenge streak <strong className="text-text-primary">{days(challenge.current_streak)}</strong></span>
      </div>
    </div>
  );
}

export function DailyQuizPerformance({ summary }: { summary: DashboardSummary }) {
  return (
    <div className="mt-5 border-t border-border-subtle pt-4">
      <h3 className="text-sm font-semibold">Daily quiz performance</h3>
      <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-text-secondary">Overall accuracy</dt><dd className="font-semibold">{score(summary.daily_quiz_accuracy)}</dd></div>
        <div><dt className="text-text-secondary">Longest streak</dt><dd className="font-semibold">{days(summary.longest_daily_quiz_streak)}</dd></div>
      </dl>
    </div>
  );
}

function ScoreBar({ accuracy }: { accuracy: number }) {
  return (
    <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-surface-subtle">
      <span className="block h-full rounded-full bg-copper" style={{ width: `${accuracy}%` }} />
    </span>
  );
}

export function AssessmentAnalytics({ performance }: { performance: DashboardPerformance }) {
  const { assessments, weak_subtopics: weakSubtopics } = performance;
  return (
    <div className="mt-4 space-y-5">
      <div>
        <h3 className="text-sm font-semibold">Recent assessment scores</h3>
        {assessments.length === 0 ? (
          <p className="mt-2 text-sm text-text-secondary">Complete an assessment to see your scores and revision topics here.</p>
        ) : (
          <ol className="mt-1 divide-y divide-border-subtle">
            {assessments.map(item => (
              <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-3 text-sm">
                <div className="min-w-0">
                  <Link className={`${textLink} wrap-break-word`} to={assessmentResultLink(item.id)}>{item.topic}</Link>
                  <p className="text-xs text-text-secondary">
                    <time dateTime={item.submitted_at}>{date.format(new Date(item.submitted_at))}</time> · {item.correct_count}/{item.question_count} correct
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{score(item.accuracy)}</span>
                <div className="col-span-2"><ScoreBar accuracy={item.accuracy} /></div>
              </li>
            ))}
          </ol>
        )}
      </div>
      {assessments.length > 0 && (
        <div className="border-t border-border-subtle pt-4">
          <h3 className="text-sm font-semibold">Revision priorities</h3>
          {weakSubtopics.length === 0 ? (
            <p className="mt-2 text-sm text-text-secondary">Your recorded assessments have no subtopics with missed answers.</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-text-secondary">Start with the subtopics where you missed questions. Review your answers, then try another assessment to check your understanding.</p>
              <ul className="mt-2 divide-y divide-border-subtle text-sm">
                {weakSubtopics.map(item => (
                  <li key={item.subtopic} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                    <span className="min-w-0 wrap-break-word font-medium">{item.subtopic}</span>
                    <span className="text-text-secondary tabular-nums">{item.correct_count}/{item.question_count} correct · {score(item.accuracy)}</span>
                  </li>
                ))}
              </ul>
              <Link className={`${textLink} mt-3 inline-block text-sm`} to={`/quiz?${new URLSearchParams({ topic: weakSubtopics[0].subtopic })}`}>
                Practise {weakSubtopics[0].subtopic}
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function RecentActivity({ items }: { items: DashboardActivity[] }) {
  if (!items.length) {
    return <p className="mt-3 text-sm text-text-secondary">Your completed quizzes, assessments, uploads and Tutor conversations will appear here.</p>;
  }
  return (
    <ol className="mt-2 divide-y divide-border-subtle">
      {items.map(item => {
        const { label, icon } = activityLabels[item.type];
        return (
          <li key={`${item.type}:${item.id}`}>
            <Link to={activityLink(item)} className="group flex gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
              <span aria-hidden="true" className="material-symbols-outlined mt-0.5 h-fit rounded-lg bg-surface-subtle p-1.5 text-[18px] text-copper">{icon}</span>
              <div className="min-w-0">
                <p className="text-xs text-text-secondary">{label}</p>
                <p className="wrap-break-word text-sm font-semibold group-hover:underline">{item.title}</p>
                <time className="mt-0.5 block text-xs text-text-secondary" dateTime={item.occurred_at}>
                  {timestamp.format(new Date(item.occurred_at))}
                </time>
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
