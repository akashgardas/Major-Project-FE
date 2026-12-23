import { useState } from 'react';
import { ArrowRight, BookOpen, Clock, GraduationCap, Route, Target } from 'lucide-react';
import type { CoursePreferences } from '../../types/course';
import type { SubjectSuggestion } from './library';
import { SubjectVisual } from './CourseLibrary';
import { subjectTheme } from './library';
import { LoadingState } from '../ui/LoadingState';
import { input, primary } from '../dailyQuiz/styles';

export type CourseSetupOptions = { subject: string; suggestions: SubjectSuggestion[]; profileGoal: string | null };
const currentPresets = ['Beginner', 'Intermediate', 'Advanced'];
const targetPresets = ['Foundational understanding', 'Practical proficiency', 'Advanced application'];
type Draft = Omit<CoursePreferences, 'duration_days' | 'daily_study_minutes'> & { duration_days: string; daily_study_minutes: string };

export function CourseSetupFields({ id, setup, busy, submitLabel }: { id: string; setup: CourseSetupOptions; busy: boolean; submitLabel: string }) {
  const [draft, setDraft] = useState<Draft>({
    title: setup.subject, subject: setup.subject, current_knowledge_level: '', target_knowledge_level: '', learning_objective: '', duration_days: '', daily_study_minutes: '',
  });
  const [expandedSuggestions, setExpandedSuggestions] = useState(false);
  const suggestions = expandedSuggestions ? setup.suggestions : setup.suggestions.slice(0, 6);
  const set = (field: keyof Draft, value: string) => setDraft(previous => ({ ...previous, [field]: value }));
  function applyPreset(event: React.MouseEvent<HTMLButtonElement>, field: keyof Draft, value: string) {
    const control = event.currentTarget.form?.elements.namedItem(field) as HTMLInputElement | HTMLTextAreaElement | null;
    control?.setCustomValidity('');
    set(field, value);
  }
  function chooseSubject(event: React.MouseEvent<HTMLButtonElement>, subject: string) {
    const form = event.currentTarget.form;
    (form?.elements.namedItem('subject') as HTMLInputElement | null)?.setCustomValidity('');
    if (!draft.title.trim() || draft.title === draft.subject) {
      (form?.elements.namedItem('title') as HTMLInputElement | null)?.setCustomValidity('');
      setDraft(previous => ({ ...previous, subject, title: subject }));
    } else set('subject', subject);
  }
  const profileGoal = setup.profileGoal?.trim();
  const ready = [draft.subject, draft.title, draft.current_knowledge_level, draft.target_knowledge_level, draft.learning_objective].every(value => Boolean(value.trim()));

  return <div className="course-setup-grid">
    <fieldset disabled={busy} className="course-setup-sections">
      <section className="course-setup-panel" aria-labelledby={`${id}-subject-heading`}>
        <div className="course-setup-heading"><span className="course-section-icon"><BookOpen size={22} aria-hidden="true" /></span><div><h2 id={`${id}-subject-heading`} className="text-xl font-bold">Choose your subject</h2><p className="text-sm text-text-secondary">Define the area you want to study and name your course.</p></div></div>
        <div className="course-setup-fields"><label htmlFor={`${id}-subject`} className="min-w-0 font-semibold">Subject<input id={`${id}-subject`} name="subject" value={draft.subject} onChange={event => set('subject', event.target.value)} maxLength={160} required className={input} placeholder="e.g. Data science" /></label>
          <label htmlFor={`${id}-title`} className="min-w-0 font-semibold">Course title<input id={`${id}-title`} name="title" value={draft.title} onChange={event => set('title', event.target.value)} maxLength={160} required className={input} placeholder="e.g. Data analysis foundations" /></label></div>
        <div className="mt-5"><p className="mb-3 text-sm font-semibold">Subject suggestions</p><div className="course-setup-suggestions">{suggestions.map(item => <button type="button" key={item.subject} aria-pressed={draft.subject === item.subject} onClick={event => chooseSubject(event, item.subject)}><SubjectVisual theme={item.theme} /><span className="min-w-0 wrap-break-word">{item.subject}</span></button>)}</div>{setup.suggestions.length > 6 && <button type="button" className="library-text-link mt-3" aria-expanded={expandedSuggestions} onClick={() => setExpandedSuggestions(value => !value)}>{expandedSuggestions ? 'Show fewer subjects' : 'More subjects'}</button>}</div>
      </section>
      <section className="course-setup-panel" aria-labelledby={`${id}-goal-heading`}>
        <div className="course-setup-heading"><span className="course-section-icon" data-tone="sage"><Target size={22} aria-hidden="true" /></span><div><h2 id={`${id}-goal-heading`} className="text-xl font-bold">Set your learning goal</h2><p className="text-sm text-text-secondary">Describe what you want to know or be able to do.</p></div></div>
        <label className="block font-semibold">Learning objective<textarea name="learning_objective" value={draft.learning_objective} onChange={event => set('learning_objective', event.target.value)} required rows={4} maxLength={600} className={input} placeholder="By the end of this course, I want to be able to…" /></label>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-text-secondary">{draft.learning_objective.length}/600 characters</span>{profileGoal && Array.from(profileGoal).length <= 600 && !profileGoal.includes('\0') && <button type="button" className="library-text-link" onClick={event => applyPreset(event, 'learning_objective', profileGoal)}>Use my profile learning goal</button>}</div>
      </section>
      <section className="course-setup-panel" aria-labelledby={`${id}-level-heading`}>
        <div className="course-setup-heading"><span className="course-section-icon" data-tone="blue"><GraduationCap size={22} aria-hidden="true" /></span><div><h2 id={`${id}-level-heading`} className="text-xl font-bold">Choose your starting point</h2><p className="text-sm text-text-secondary">Select a level or describe your existing knowledge and target in your own words.</p></div></div>
        <div className="space-y-5"><div><label htmlFor={`${id}-current`} className="font-semibold">Current knowledge level</label><div className="course-level-presets">{currentPresets.map(value => <button key={value} type="button" aria-pressed={draft.current_knowledge_level === value} onClick={event => applyPreset(event, 'current_knowledge_level', value)}>{value}</button>)}</div><input id={`${id}-current`} name="current_knowledge_level" value={draft.current_knowledge_level} onChange={event => set('current_knowledge_level', event.target.value)} required maxLength={120} className={input} placeholder="e.g. New to Python, familiar with logic" /></div>
          <div><label htmlFor={`${id}-target`} className="font-semibold">Target knowledge level</label><div className="course-level-presets">{targetPresets.map(value => <button key={value} type="button" aria-pressed={draft.target_knowledge_level === value} onClick={event => applyPreset(event, 'target_knowledge_level', value)}>{value}</button>)}</div><input id={`${id}-target`} name="target_knowledge_level" value={draft.target_knowledge_level} onChange={event => set('target_knowledge_level', event.target.value)} required maxLength={120} className={input} placeholder="e.g. Build projects independently" /></div></div>
      </section>
      <section className="course-setup-panel" aria-labelledby={`${id}-time-heading`}>
        <div className="course-setup-heading"><span className="course-section-icon" data-tone="terracotta"><Clock size={22} aria-hidden="true" /></span><div><h2 id={`${id}-time-heading`} className="text-xl font-bold">Fit learning into your schedule</h2><p className="text-sm text-text-secondary">Optional time preferences help shape your roadmap.</p></div></div>
        <div className="course-setup-fields"><label className="min-w-0 font-semibold">Duration in days <span className="font-normal text-text-secondary">(optional)</span><input type="number" name="duration_days" min={1} max={3650} step={1} value={draft.duration_days} onChange={event => set('duration_days', event.target.value)} className={input} placeholder="e.g. 30" /></label><label className="min-w-0 font-semibold">Daily study time in minutes <span className="font-normal text-text-secondary">(optional)</span><input type="number" name="daily_study_minutes" min={1} max={1440} step={1} value={draft.daily_study_minutes} onChange={event => set('daily_study_minutes', event.target.value)} className={input} placeholder="e.g. 45" /></label></div>
      </section>
    </fieldset>
    <aside className="course-setup-summary" data-generating={busy} aria-label="Course setup summary">
      <div className="course-summary-cover" data-subject={subjectTheme(draft.subject)}><SubjectVisual theme={subjectTheme(draft.subject)} large /><Route size={34} aria-hidden="true" className="course-summary-route" /></div>
      <div className="course-summary-content"><h2 className="text-xl font-bold">Your course setup</h2><p className="mt-1 text-sm text-text-secondary">Review your preferences before generating a roadmap.</p>
        <dl className="course-summary-values">{[
          ['Course title', draft.title], ['Subject', draft.subject], ['Learning objective', draft.learning_objective], ['Starting level', draft.current_knowledge_level], ['Target level', draft.target_knowledge_level], ['Duration', draft.duration_days ? `${draft.duration_days} days` : 'Flexible'], ['Daily study time', draft.daily_study_minutes ? `${draft.daily_study_minutes} minutes` : 'Flexible'],
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.trim() || 'Not set'}</dd></div>)}</dl>
        {busy ? <div className="course-generation"><LoadingState variant="panel">Preparing your learning roadmap</LoadingState><p className="mt-2 text-sm text-text-secondary">Your roadmap will open once generation completes.</p></div> : <p className="mb-3 text-sm text-text-secondary">{ready ? 'Your required course preferences are entered.' : 'Complete the required course preferences to generate.'}</p>}
        <button type="submit" disabled={busy} className={`${primary} course-generate-button`}>{submitLabel}<ArrowRight size={19} aria-hidden="true" /></button>
      </div>
    </aside>
  </div>;
}
