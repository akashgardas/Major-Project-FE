import { CheckCircle, XCircle } from 'lucide-react';
import { PracticeRing } from './PracticeCentre';
import { useEffect, useRef, useState } from 'react';
import type { AssessmentAnswer, OptionIndex } from '../../types/assessment';
import { optionLabels } from '../../types/assessment';
import type { ChallengeDetail, DailyQuiz, DailyQuizResult } from '../../types/dailyQuiz';
import { displayDate } from './dates';
import { panel, primary, secondary } from './styles';

export function DailyQuizAttempt({ quiz, busy, onSubmit, onBack }: {
  quiz: DailyQuiz; busy: boolean; onSubmit: (answers: AssessmentAnswer[]) => void; onBack: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (confirming) dialog.current?.showModal(); }, [confirming]);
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
      <div className="practice-track mb-5" role="progressbar" aria-label="Questions answered" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={quiz.question_count}><span style={{ width: (answered / quiz.question_count * 100) + "%" }} /></div>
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
              {selected && <CheckCircle className="text-copper" size={21} aria-hidden="true" />}
            </label>
          );
        })}
      </fieldset>
      {quiz.question_count > 1 && (
        <nav className="mt-5 flex flex-wrap gap-2" aria-label="Daily quiz questions">
          <button type="button" className={secondary} disabled={busy || index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
          {quiz.questions.map((item, position) => (
            <button key={item.id} type="button" className={position === index ? primary : secondary + (answers[item.id] !== undefined ? " practice-answered" : "")}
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
          if (submission.length === quiz.question_count) setConfirming(true);
        }}>Submit quiz</button>
      </div>
      {confirming && <dialog ref={dialog} onCancel={() => setConfirming(false)} aria-labelledby="practice-confirm-title" className={panel + " practice-confirm"}><h3 id="practice-confirm-title" className="text-xl font-bold">Ready to submit?</h3><p className="mt-2 text-text-secondary">{answered} of {quiz.question_count} questions answered. Your answers will be final.</p><div className="flex flex-wrap gap-3 mt-5"><button autoFocus className={secondary} onClick={() => setConfirming(false)}>Keep practicing</button><button className={primary} disabled={busy} onClick={() => { setConfirming(false); onSubmit(quiz.questions.map(item => ({ question_id: item.id, selected_option: answers[item.id]! }))); }}>Confirm submission</button></div></dialog>}
    </section>
  );
}

export function DailyQuizReview({ result, challenge, onBack }: { result: DailyQuizResult; challenge?: ChallengeDetail; onBack: () => void }) {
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
      <div className="practice-result-summary"><PracticeRing value={result.accuracy} label={result.accuracy + "% accuracy"} detail="accuracy" /><div><h3 className="text-xl font-bold">{result.correct_count}/{result.question_count} correct</h3><p className="flex items-center gap-2 mt-2 text-success-text"><CheckCircle size={18} />{result.correct_count} correct</p><p className="flex items-center gap-2 mt-1 text-error"><XCircle size={18} />{result.question_count - result.correct_count} incorrect</p>{challenge && <p className="mt-3 text-text-secondary">{challenge.completed_days}/{challenge.duration_days} scheduled quizzes completed · {challenge.current_streak} day streak</p>}</div></div>
      {result.questions.some(question => !question.is_correct) && <div className="practice-revision"><h3 className="font-bold">Review these concepts</h3><p className="text-sm text-text-secondary mt-1">Based on missed answers in this quiz.</p><div className="flex flex-wrap gap-2 mt-3">{[...new Set(result.questions.filter(question => !question.is_correct).map(question => question.subtopic))].filter(Boolean).map(topic => <span className="practice-chip" key={topic}>{topic}</span>)}</div></div>}
      <h3 className="mt-6 mb-3 font-bold text-xl">Answer review</h3>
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
            <div className="practice-explanation"><strong>Explanation</strong><p className="mt-1 text-text-secondary whitespace-pre-wrap wrap-break-word">{question.explanation}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}
