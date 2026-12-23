import { useState } from 'react';
import type { CSSProperties, Ref } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Lightbulb, MessageSquare, RotateCcw, X } from 'lucide-react';
import { optionLabels } from '../../types/assessment';
import type { AssessmentResult } from '../../types/assessment';
import { DifficultyLabel } from './AssessmentCentre';
import { assessmentPanel, assessmentPrimary, assessmentSecondary } from './styles';

export function AssessmentResults({ result, headingRef, onRetake, tutorLink }: {
  result: AssessmentResult; headingRef: Ref<HTMLHeadingElement>; onRetake: () => void; tutorLink: string;
}) {
  const [filter, setFilter] = useState<'all' | 'incorrect' | 'correct'>('all');
  const counts = [
    { label: 'Correct', value: result.correct_count, tone: 'sage' },
    { label: 'Incorrect', value: result.question_count - result.correct_count, tone: 'terracotta' },
    { label: 'Unanswered', value: 0, tone: 'neutral' },
  ];
  const questions = result.questions.map((question, index) => ({ question, index })).filter(({ question }) => filter === 'all' || question.is_correct === (filter === 'correct'));

  return <div className="space-y-6">
    <section className={`${assessmentPanel} assessment-result-summary`}>
      <div><h2 ref={headingRef} tabIndex={-1} className="font-headline-md text-2xl font-bold">Assessment results</h2><p className="mt-2 flex flex-wrap items-center gap-2 text-text-secondary wrap-break-word">{result.topic} <DifficultyLabel difficulty={result.difficulty} /></p></div>
      <div className="assessment-score-layout mt-6"><div className="assessment-score-ring" role="progressbar" aria-label="Assessment score" aria-valuenow={result.accuracy} aria-valuemin={0} aria-valuemax={100} style={{ '--assessment-score': `${result.accuracy}%` } as CSSProperties}><div><strong>{result.accuracy}%</strong><span className="text-sm text-text-secondary">Overall score</span></div></div>
        <div className="min-w-0"><p className="text-xl font-semibold">{result.correct_count} of {result.question_count} correct</p><p className="mt-1 text-sm text-text-secondary">Submitted {new Date(result.submitted_at).toLocaleDateString()}</p><dl className="assessment-result-counts mt-5">{counts.map(({ label, value, tone }) => <div key={label} className="assessment-tone rounded-xl p-4" data-tone={tone}><dt className="text-sm">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd></div>)}</dl></div>
      </div><div className="mt-6 flex flex-wrap gap-3 border-t border-border-subtle pt-5"><button type="button" className={assessmentPrimary} onClick={onRetake}><RotateCcw size={18} aria-hidden="true" /> Retake assessment</button><Link className={assessmentSecondary} to={tutorLink}><MessageSquare size={18} aria-hidden="true" /> Study with AI Tutor</Link></div>
    </section>
    <div className="assessment-result-grid">
      <section className={assessmentPanel}><div className="flex items-center gap-2"><BookOpen size={21} className="text-copper" aria-hidden="true" /><h3 className="text-xl font-bold">Subtopic performance</h3></div><ul className="mt-5 space-y-5">{result.subtopic_accuracy.map(subtopic => <li key={subtopic.subtopic}><div className="mb-2 flex flex-wrap justify-between gap-x-3 text-sm"><span className="font-semibold wrap-break-word">{subtopic.subtopic}</span><span className="text-text-secondary">{subtopic.correct_count}/{subtopic.question_count} correct · {subtopic.accuracy}%</span></div><div role="progressbar" aria-label={`${subtopic.subtopic} accuracy`} aria-valuenow={subtopic.accuracy} aria-valuemin={0} aria-valuemax={100} className="assessment-progress"><div className={subtopic.accuracy === 100 ? 'assessment-progress-good' : ''} style={{ width: `${subtopic.accuracy}%` }} /></div></li>)}</ul></section>
      <section className={assessmentPanel}><div className="flex items-center gap-2"><Lightbulb size={21} className="text-copper" aria-hidden="true" /><h3 className="text-xl font-bold">Revision recommendations</h3></div>{result.revision_recommendations.length ? <ul className="mt-4 space-y-3">{result.revision_recommendations.map(recommendation => <li key={recommendation} className="assessment-recommendation wrap-break-word">{recommendation}</li>)}</ul> : <p className="mt-4 text-text-secondary">{result.correct_count === result.question_count ? 'You answered every question correctly.' : 'No revision recommendations are available for this assessment.'}</p>}</section>
    </div>
    <section className={assessmentPanel}><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="text-2xl font-bold">Question review</h3><p className="mt-1 text-sm text-text-secondary">Compare your answers and study the explanations.</p></div><div role="group" aria-label="Filter question review" className="flex flex-wrap gap-2">{(['all', 'incorrect', 'correct'] as const).map(value => <button type="button" key={value} aria-pressed={filter === value} className="assessment-preset capitalize" onClick={() => setFilter(value)}>{value}</button>)}</div></div>
      {!questions.length && <p className="mt-4 text-sm text-text-secondary">No {filter} answers to review.</p>}
      <ol className="mt-5 space-y-4">{questions.map(({ question, index }) => <li key={question.id} className="assessment-review-item"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-text-secondary">Question {index + 1} · {question.subtopic}</span><span className="assessment-tone assessment-difficulty" data-tone={question.is_correct ? 'sage' : 'terracotta'}>{question.is_correct ? <Check size={14} /> : <X size={14} />}{question.is_correct ? 'Correct' : 'Incorrect'}</span></div><h4 className="text-lg font-semibold whitespace-pre-wrap wrap-break-word">{question.question_text}</h4><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="assessment-tone rounded-xl p-4" data-tone={question.is_correct ? 'sage' : 'terracotta'}><p className="text-sm font-semibold">Your answer</p><p className="mt-1 whitespace-pre-wrap wrap-break-word">{optionLabels[question.selected_option]}. {question.options[question.selected_option]}</p></div><div className="assessment-tone rounded-xl p-4" data-tone="sage"><p className="text-sm font-semibold">Correct answer</p><p className="mt-1 whitespace-pre-wrap wrap-break-word">{optionLabels[question.correct_option]}. {question.options[question.correct_option]}</p></div></div><div className="mt-4 border-t border-border-subtle pt-4"><p className="text-sm font-semibold">Explanation</p><p className="mt-1 leading-relaxed text-text-secondary whitespace-pre-wrap wrap-break-word">{question.explanation}</p></div></li>)}</ol>
    </section>
  </div>;
}
