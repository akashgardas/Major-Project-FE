import { useId } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { input, primary } from '../dailyQuiz/styles';
import type { CoursePreferences } from '../../types/course';

type Props = {
  initial?: CoursePreferences;
  renderSetup?: (id: string) => ReactNode;
  busy: boolean;
  submitLabel: string;
  onSubmit: (preferences: CoursePreferences) => void;
};

function readText(form: FormData, name: string, limit: number) {
  const value = String(form.get(name) ?? '').trim();
  if (!value || value.includes('\0') || Array.from(value).length > limit) {
    throw new Error(`Enter valid text between 1 and ${limit} characters.`);
  }
  return value;
}

function readNumber(form: FormData, name: string, limit: number) {
  const value = String(form.get(name) ?? '');
  if (!value) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > limit) {
    throw new Error(`Enter a whole number between 1 and ${limit}.`);
  }
  return number;
}

export function CourseForm({ initial, renderSetup, busy, submitLabel, onSubmit }: Props) {
  const id = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const controls = event.currentTarget.elements;
    const read = <T,>(name: string, parse: () => T): T => {
      try {
        return parse();
      } catch (error) {
        const control = controls.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
        control.setCustomValidity((error as Error).message);
        control.reportValidity();
        throw error;
      }
    };
    let preferences: CoursePreferences;
    try {
      preferences = {
        title: read('title', () => readText(form, 'title', 160)),
        subject: read('subject', () => readText(form, 'subject', 160)),
        current_knowledge_level: read('current_knowledge_level', () => readText(form, 'current_knowledge_level', 120)),
        target_knowledge_level: read('target_knowledge_level', () => readText(form, 'target_knowledge_level', 120)),
        learning_objective: read('learning_objective', () => readText(form, 'learning_objective', 600)),
        duration_days: read('duration_days', () => readNumber(form, 'duration_days', 3650)),
        daily_study_minutes: read('daily_study_minutes', () => readNumber(form, 'daily_study_minutes', 1440)),
      };
    } catch {
      return;
    }
    onSubmit(preferences);
  }

  function clearValidation(event: FormEvent<HTMLFormElement>) {
    const control = event.target;
    if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) control.setCustomValidity('');
  }

  if (renderSetup) return <form onSubmit={submit} onInput={clearValidation}>{renderSetup(id)}</form>;

  const fields = [
    { name: 'subject', label: 'Subject', max: 160, placeholder: 'e.g. Data visualization' },
    { name: 'title', label: 'Course title', max: 160, placeholder: 'e.g. Build effective dashboards' },
    { name: 'current_knowledge_level', label: 'Current knowledge level', max: 120, placeholder: 'e.g. New to charts, familiar with spreadsheets' },
    { name: 'target_knowledge_level', label: 'Target knowledge level', max: 120, placeholder: 'e.g. Build interactive dashboards independently' },
  ] as const;
  const counts = [
    { name: 'duration_days', label: 'Duration in days', max: 3650 },
    { name: 'daily_study_minutes', label: 'Daily study time in minutes', max: 1440 },
  ] as const;

  return (
    <form onSubmit={submit} className="space-y-6" onInput={clearValidation}>
      <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
        {fields.map(field => (
          <label key={field.name} htmlFor={`${id}-${field.name}`} className="min-w-0 text-sm font-semibold">
            {field.label}
            <input id={`${id}-${field.name}`} name={field.name} defaultValue={initial?.[field.name]}
              required maxLength={field.max} className={input} placeholder={field.placeholder} />
          </label>
        ))}
        <label className="text-sm font-semibold sm:col-span-2">
          Learning objective
          <textarea name="learning_objective" defaultValue={initial?.learning_objective} required rows={3} maxLength={600}
            className={input} placeholder="Describe what you want to be able to do by the end." />
        </label>
        {counts.map(field => (
          <label key={field.name} className="text-sm font-semibold">
            {field.label} <span className="font-normal text-text-secondary">(optional)</span>
            <input name={field.name} type="number" min={1} max={field.max} step={1}
              defaultValue={initial?.[field.name] ?? ''} className={input} />
          </label>
        ))}
      </fieldset>
      <button type="submit" className={primary} disabled={busy}>{submitLabel}</button>
    </form>
  );
}
