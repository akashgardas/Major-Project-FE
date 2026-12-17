import type { Ref } from 'react';
import { optionLabels } from '../../types/assessment';
import type { AssessmentResult } from '../../types/assessment';

const panel = 'bg-surface-card border border-border-subtle rounded-xl p-5 sm:p-6 shadow-sm';

export function AssessmentResults({ result, headingRef }: { result: AssessmentResult; headingRef: Ref<HTMLHeadingElement> }) {
  // The submission contract requires an answer for every question.
  const counts = [
    { label: 'Correct', value: result.correct_count, color: 'text-success-text' },
    { label: 'Incorrect', value: result.question_count - result.correct_count, color: 'text-error' },
    { label: 'Unanswered', value: 0, color: 'text-text-primary' },
  ];

  return (
    <>
      <section className={`${panel} border-l-4 border-l-primary-navy`}>
        <h2 ref={headingRef} tabIndex={-1} className="font-headline-lg text-2xl font-bold">Assessment results</h2>
        <p className="mt-1 text-text-secondary wrap-break-word">{result.topic} · <span className="capitalize">{result.difficulty}</span></p>
        <p className="my-4 font-headline-lg text-3xl font-bold">
          {result.correct_count}/{result.question_count} <span className="ml-2 text-xl text-text-secondary">({result.accuracy}%)</span>
        </p>
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          {counts.map(({ label, value, color }) => (
            <div key={label} className="rounded-lg border border-border-subtle bg-surface-subtle p-2 sm:p-3">
              <dt className="text-xs sm:text-sm text-text-secondary">{label}</dt>
              <dd className={`text-lg font-bold ${color}`}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={panel}>
        <h3 className="mb-4 font-headline-sm text-lg font-bold">Subtopic performance</h3>
        <ul className="space-y-4">
          {result.subtopic_accuracy.map(subtopic => (
            <li key={subtopic.subtopic}>
              <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="min-w-0 font-semibold wrap-break-word">{subtopic.subtopic}</span>
                <span className="text-text-secondary">{subtopic.correct_count}/{subtopic.question_count} correct · {subtopic.accuracy}%</span>
              </div>
              <div aria-hidden="true" className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                <div className="h-full bg-copper" style={{ width: `${subtopic.accuracy}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={panel}>
        <h3 className="mb-3 font-headline-sm text-lg font-bold">Revision recommendations</h3>
        {result.revision_recommendations.length ? (
          <ul className="list-disc space-y-2 pl-5 text-text-secondary wrap-break-word">
            {result.revision_recommendations.map(recommendation => <li key={recommendation}>{recommendation}</li>)}
          </ul>
        ) : <p className="text-text-secondary">You answered every question correctly.</p>}
      </section>

      <section className={panel}>
        <h3 className="mb-4 font-headline-sm text-lg font-bold">Question review</h3>
        <ol className="space-y-3">
          {result.questions.map((question, index) => (
            <li key={question.id} className="rounded-lg border border-border-subtle bg-surface-subtle p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-text-secondary">Question {index + 1}</span>
                <span className={`text-sm font-semibold ${question.is_correct ? 'text-success-text' : 'text-error'}`}>
                  {question.is_correct ? 'Correct' : 'Incorrect'}
                </span>
              </div>
              <h4 className="mb-2 font-semibold whitespace-pre-wrap wrap-break-word">{question.question_text}</h4>
              <p className="whitespace-pre-wrap wrap-break-word"><strong>Your answer</strong> · {optionLabels[question.selected_option]}. {question.options[question.selected_option]}</p>
              <p className="mt-1 whitespace-pre-wrap wrap-break-word"><strong>Correct answer</strong> · {optionLabels[question.correct_option]}. {question.options[question.correct_option]}</p>
              <p className="mt-2 text-text-secondary whitespace-pre-wrap wrap-break-word">{question.explanation}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
