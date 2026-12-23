import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { StudentAvatar } from '../components/ui/StudentAvatar';
import { useStudent } from '../contexts/authContext';
import { buildProfileUpdate, toProfileForm } from '../profileForm';
import type { ProfileErrors, ProfileForm } from '../profileForm';
import { api } from '../services/api';

const inputStyle = 'mt-1.5 block w-full rounded-lg border border-input-border bg-page-bg px-3 py-2.5 text-text-primary focus:border-input-focus focus:outline-none focus:ring-1 focus:ring-input-focus aria-invalid:border-error-clr';

function Field({ label, hint, error, children }: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-semibold text-text-primary">{label}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': hint || error ? `${id}-hint` : undefined })}
      {(error || hint) && <p id={`${id}-hint`} className={`mt-1.5 text-sm ${error ? 'text-error-clr' : 'text-text-secondary'}`}>{error || hint}</p>}
    </div>
  );
}

export function Profile() {
  const student = useStudent();
  const current = toProfileForm(student);
  const [draft, setDraft] = useState<ProfileForm>();
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; message: string }>();
  const [saving, setSaving] = useState(false);
  const form = draft ?? current;
  const { update, errors: nextErrors } = buildProfileUpdate(form, current);
  const dirty = Object.keys(update).length > 0 || Object.keys(nextErrors).length > 0;

  function edit<K extends keyof ProfileForm>(field: K, value: ProfileForm[K]) {
    setDraft(previous => ({ ...(previous ?? current), [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
    setFeedback(undefined);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || saving) return;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFeedback({ kind: 'error', message: 'Check the highlighted fields.' });
      return;
    }
    setSaving(true);
    setFeedback(undefined);
    try {
      await api.updateProfile(update);
      setDraft(undefined);
      setFeedback({ kind: 'success', message: 'Profile saved.' });
    } catch (error) {
      setFeedback({ kind: 'error', message: error instanceof Error && error.name !== 'TypeError'
        ? error.message : 'Couldn’t reach the server. Try saving again.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-7 lg:p-10">
      <h1 className="font-headline-xl text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Student profile</h1>
      <section aria-label="Account details" className="rounded-xl border border-border-subtle bg-surface-card p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-4">
          <StudentAvatar name={student.name} className="size-16 text-xl" />
          <h2 className="min-w-0 break-words font-headline-md text-xl font-bold text-text-primary">{student.name}</h2>
        </div>
        <dl className="mt-5 grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-sm font-semibold text-text-secondary">Email address</dt>
            <dd className="mt-1 break-all text-sm text-text-primary">{student.email}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm font-semibold text-text-secondary">Student ID</dt>
            <dd className="mt-1 break-all text-sm text-text-primary">{student.id}</dd>
          </div>
          {student.created_at && (
            <div>
              <dt className="text-sm font-semibold text-text-secondary">Account created</dt>
              <dd className="mt-1 text-sm text-text-primary">
                <time dateTime={student.created_at}>
                  {new Date(student.created_at).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' })}
                </time>
              </dd>
            </div>
          )}
        </dl>
      </section>
      <form noValidate onSubmit={save} className="rounded-xl border border-border-subtle bg-surface-card p-5 shadow-sm sm:p-6">
        <fieldset disabled={saving} className="min-w-0 disabled:opacity-70">
          <legend className="font-headline-md text-xl font-bold text-text-primary">Profile details</legend>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field label="Full name" error={errors.name}>
              {props => <input {...props} required autoComplete="name" className={inputStyle} value={form.name} onChange={event => edit('name', event.target.value)} />}
            </Field>
            <Field label="Educational level" error={errors.educational_level}>
              {props => <input {...props} className={inputStyle} value={form.educational_level} onChange={event => edit('educational_level', event.target.value)} />}
            </Field>
            <Field label="Areas of interest" hint="Enter one interest per line." error={errors.interests}>
              {props => <textarea {...props} rows={4} className={inputStyle} value={form.interests} onChange={event => edit('interests', event.target.value)} />}
            </Field>
            <Field label="Learning goals" error={errors.learning_goals}>
              {props => <textarea {...props} rows={4} className={inputStyle} value={form.learning_goals} onChange={event => edit('learning_goals', event.target.value)} />}
            </Field>
            <Field label="Preferred difficulty">
              {props => (
                <select {...props} className={inputStyle} value={form.preferred_difficulty}
                  onChange={event => edit('preferred_difficulty', event.target.value as ProfileForm['preferred_difficulty'])}>
                  <option value="">No preference</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              )}
            </Field>
            <Field label="Daily learning target (minutes)" error={errors.daily_learning_target}>
              {props => <input {...props} inputMode="numeric" className={inputStyle} value={form.daily_learning_target} onChange={event => edit('daily_learning_target', event.target.value)} />}
            </Field>
          </div>
        </fieldset>
        {feedback && (
          <p role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`mt-5 rounded-lg border px-3 py-2.5 text-sm ${feedback.kind === 'error'
              ? 'border-error-clr/30 bg-error-container text-error-clr' : 'border-success-text/30 bg-success-container text-success-text'}`}>
            {feedback.message}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" disabled={!dirty || saving} onClick={() => { setDraft(undefined); setErrors({}); setFeedback(undefined); }}
            className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-semibold text-text-primary hover:bg-surface-subtle disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={!dirty || saving}
            className="rounded-lg bg-primary-navy px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
