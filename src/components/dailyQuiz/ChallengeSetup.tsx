import { useState } from 'react';
import { assessmentDifficulties } from '../../types/assessment';
import { challengeDurations, dailyQuestionCounts, defaultChallengeTimezone } from '../../types/dailyQuiz';
import type { CreateChallenge } from '../../types/dailyQuiz';
import { input, panel, primary } from './styles';

export function ChallengeSetup({ busy, onCreate, fixedTopic, suggestions }: {
  busy: boolean; onCreate: (payload: CreateChallenge) => void; fixedTopic?: string; suggestions?: string[];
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
        {suggestions && !fixedTopic && <div><p className="text-sm font-semibold mb-2">Suggested topics</p><div className="flex flex-wrap gap-2">{suggestions.map(value => <button key={value} type="button" className="practice-chip" onClick={() => setTopic(value)}>{value}</button>)}</div></div>}
        {suggestions ? <div className="practice-setup-options">
          <fieldset><legend>Challenge duration</legend><div className="practice-options">{challengeDurations.map(days => <button key={days} type="button" aria-pressed={duration === days} onClick={() => setDuration(days)}><strong>{days}</strong><span>days</span></button>)}</div></fieldset>
          <fieldset><legend>Questions per day</legend><div className="practice-options">{dailyQuestionCounts.map(value => <button key={value} type="button" aria-pressed={count === value} onClick={() => setCount(value)}><strong>{value}</strong></button>)}</div></fieldset>
          <fieldset><legend>Starting difficulty</legend><div className="practice-options">{assessmentDifficulties.map(level => <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}><strong className="capitalize">{level}</strong><span>{level === "easy" ? "Build foundations" : level === "medium" ? "Apply knowledge" : "Challenge yourself"}</span></button>)}</div></fieldset>
        </div> : (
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

        )}
        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-4 text-sm">
          <h3 className="mb-1 font-semibold">Challenge preview</h3>
          {trimmedTopic && <p className="mb-1 wrap-break-word">{trimmedTopic}</p>}
          <p className="text-text-secondary">{duration} days · {duration * count} planned questions{suggestions && " · " + difficulty + " starting difficulty"}</p>
          <p className="text-text-secondary">Timezone · {timezone}</p>
        </div>
        <button type="submit" className={primary} disabled={!trimmedTopic || busy}>Start Challenge</button>
      </fieldset>
    </form>
  );
}
