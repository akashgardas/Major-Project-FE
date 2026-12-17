import { useState } from 'react';
import { assessmentDifficulties } from '../../types/assessment';
import { challengeDurations, dailyQuestionCounts, defaultChallengeTimezone } from '../../types/dailyQuiz';
import type { CreateChallenge } from '../../types/dailyQuiz';
import { input, panel, primary } from './styles';

export function ChallengeSetup({ busy, onCreate, fixedTopic }: {
  busy: boolean; onCreate: (payload: CreateChallenge) => void; fixedTopic?: string;
}) {
  const [topic, setTopic] = useState('');
  const [duration, setDuration] = useState<CreateChallenge['duration_days']>(7);
  const [count, setCount] = useState<CreateChallenge['questions_per_day']>(3);
  const [difficulty, setDifficulty] = useState<CreateChallenge['difficulty']>('medium');
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || defaultChallengeTimezone;
  const trimmedTopic = fixedTopic ?? topic.trim();

  return (
    <form className={`${panel} border-l-4 border-l-primary-navy`} onSubmit={event => {
      event.preventDefault();
      if (trimmedTopic) onCreate({ topic: trimmedTopic, duration_days: duration, questions_per_day: count, difficulty, timezone });
    }}>
      <h2 className="mb-5 font-headline-lg text-2xl font-bold">Start a challenge</h2>
      <fieldset disabled={busy} className="space-y-5">
        <label className="block text-sm font-semibold">
          Educational topic
          <input className={input} required maxLength={300} placeholder="e.g. Linear algebra" value={fixedTopic ?? topic} readOnly={Boolean(fixedTopic)}
            onChange={event => setTopic(event.target.value)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-semibold">
            Duration
            <select className={input} value={duration} onChange={event => setDuration(Number(event.target.value) as typeof duration)}>
              {challengeDurations.map(days => <option key={days} value={days}>{days} days</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Questions per day
            <select className={input} value={count} onChange={event => setCount(Number(event.target.value) as typeof count)}>
              {dailyQuestionCounts.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Difficulty
            <select className={input} value={difficulty} onChange={event => setDifficulty(event.target.value as typeof difficulty)}>
              {assessmentDifficulties.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
            </select>
          </label>
        </div>
        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-4 text-sm">
          <h3 className="mb-1 font-semibold">Challenge preview</h3>
          {trimmedTopic && <p className="mb-1 wrap-break-word">{trimmedTopic}</p>}
          <p className="text-text-secondary">{duration} days · {duration * count} planned questions</p>
          <p className="text-text-secondary">Timezone · {timezone}</p>
        </div>
        <button type="submit" className={primary} disabled={!trimmedTopic || busy}>Start Challenge</button>
      </fieldset>
    </form>
  );
}
