import { useEffect, useRef, useState } from 'react';
import type { AssessmentAnswer, OptionIndex } from '../../types/assessment';
import { optionLabels } from '../../types/assessment';
import type { DailyQuiz, DailyQuizResult } from '../../types/dailyQuiz';
import { displayDate } from './dates';
import { panel, primary, secondary } from './styles';

export function DailyQuizAttempt({ quiz, busy, onSubmit, onBack }: {
  quiz: DailyQuiz; busy: boolean; onSubmit: (answers: AssessmentAnswer[]) => void; onBack: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<string, OptionIndex>>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const question = quiz.questions[index];
  const answered = Object.keys(answers).length;
  useEffect(() => { heading.current?.focus(); }, [index]);

  return (
    <section className={`${panel} border-l-4 border-l-primary-navy`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-text-secondary">
        <span>Question {index + 1} of {quiz.question_count} · <span className="capitalize">{quiz.difficulty}</span></span>
        <span aria-live="polite">{answered} of {quiz.question_count} answered</span>
      </div>
      <h2 id="daily-question" ref={heading} tabIndex={-1}
        className="mb-5 font-headline-lg text-2xl font-bold whitespace-pre-wrap wrap-break-word">{question.question_text}</h2>
      <fieldset disabled={busy} aria-labelledby="daily-question" className="space-y-3">
        {question.options.map((text, optionIndex) => {
          const selected = answers[question.id] === optionIndex;
          return (
            <label key={optionIndex} className={`flex cursor-pointer items-center gap-3 rounded-lg border-2 p-3 focus-within:ring-2 focus-within:ring-input-focus sm:p-4 ${selected ? 'border-copper bg-copper/5' : 'border-border-subtle hover:border-input-focus'}`}>
              <input className="sr-only" type="radio" name={question.id} checked={selected}
                onChange={() => setAnswers(current => ({ ...current, [question.id]: optionIndex as OptionIndex }))} />
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded bg-surface-subtle text-sm font-bold">{optionLabels[optionIndex]}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap wrap-break-word">{text}</span>
              {selected && <span className="material-symbols-outlined text-copper" aria-hidden="true">check_circle</span>}
            </label>
          );
        })}
      </fieldset>
      {quiz.question_count > 1 && (
        <nav className="mt-5 flex flex-wrap gap-2" aria-label="Daily quiz questions">
          <button type="button" className={secondary} disabled={busy || index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
          {quiz.questions.map((item, position) => (
            <button key={item.id} type="button" className={position === index ? primary : secondary}
              aria-current={position === index ? 'step' : undefined}
              aria-label={`Question ${position + 1}, ${answers[item.id] === undefined ? 'unanswered' : 'answered'}`}
              disabled={busy} onClick={() => setIndex(position)}>{position + 1}</button>
          ))}
          <button type="button" className={secondary} disabled={busy || index + 1 === quiz.question_count} onClick={() => setIndex(index + 1)}>Next</button>
        </nav>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <button type="button" className={secondary} disabled={busy} onClick={onBack}>Back to challenge</button>
        <button type="button" className={primary} disabled={busy || answered !== quiz.question_count} onClick={() => {
          const submission = quiz.questions.flatMap(item => {
            const selected = answers[item.id];
            return selected === undefined ? [] : [{ question_id: item.id, selected_option: selected }];
          });
          if (submission.length === quiz.question_count && window.confirm('Submit this daily quiz for grading? Your answers will be final.')) onSubmit(submission);
        }}>Submit quiz</button>
      </div>
    </section>
  );
}

export function DailyQuizReview({ result, onBack }: { result: DailyQuizResult; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className={`${panel} border-l-4 border-l-primary-navy`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 ref={heading} tabIndex={-1} className="font-headline-lg text-2xl font-bold">Daily quiz results</h2>
          <p className="mt-1 text-sm text-text-secondary">{displayDate(result.quiz_date)} · <span className="capitalize">{result.difficulty}</span></p>
        </div>
        <button type="button" className={secondary} onClick={onBack}>Back to challenge</button>
      </div>
      <p className="my-4 font-headline-lg text-3xl font-bold">
        {result.correct_count}/{result.question_count} <span className="text-xl text-text-secondary">({result.accuracy}%)</span>
      </p>
      <ol className="divide-y divide-border-subtle border-t border-border-subtle">
        {result.questions.map((question, index) => (
          <li key={question.id} className="py-4">
            <div className="mb-2 flex justify-between gap-2 text-sm">
              <span className="text-text-secondary">Question {index + 1}</span>
              <span className={question.is_correct ? 'font-semibold text-success-text' : 'font-semibold text-error'}>
                {question.is_correct ? 'Correct' : 'Incorrect'}
              </span>
            </div>
            <h3 className="mb-2 font-semibold whitespace-pre-wrap wrap-break-word">{question.question_text}</h3>
            <p className="whitespace-pre-wrap wrap-break-word"><strong>Your answer</strong> · {optionLabels[question.selected_option]}. {question.options[question.selected_option]}</p>
            <p className="mt-1 whitespace-pre-wrap wrap-break-word"><strong>Correct answer</strong> · {optionLabels[question.correct_option]}. {question.options[question.correct_option]}</p>
            <p className="mt-2 text-text-secondary whitespace-pre-wrap wrap-break-word">{question.explanation}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
