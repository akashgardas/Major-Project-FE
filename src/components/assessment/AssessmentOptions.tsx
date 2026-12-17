import { assessmentDifficulties, assessmentQuestionCounts } from '../../types/assessment';
import type { AssessmentDifficulty, AssessmentQuestionCount } from '../../types/assessment';
import { input } from '../dailyQuiz/styles';

export function AssessmentOptions({ difficulty, count, onDifficulty, onCount }: {
  difficulty: AssessmentDifficulty;
  count: AssessmentQuestionCount;
  onDifficulty: (value: AssessmentDifficulty) => void;
  onCount: (value: AssessmentQuestionCount) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">
        Difficulty
        <select className={input} value={difficulty} onChange={event => onDifficulty(event.target.value as AssessmentDifficulty)}>
          {assessmentDifficulties.map(level => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Question count
        <select className={input} value={count} onChange={event => onCount(Number(event.target.value) as AssessmentQuestionCount)}>
          {assessmentQuestionCounts.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
    </div>
  );
}
