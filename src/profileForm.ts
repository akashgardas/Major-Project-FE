import type { ProfileUpdate, StudentProfile } from './types/student';

export type ProfileForm = {
  name: string;
  educational_level: string;
  interests: string;
  learning_goals: string;
  preferred_difficulty: NonNullable<StudentProfile['preferred_difficulty']> | '';
  daily_learning_target: string;
};

export type ProfileErrors = Partial<Record<keyof ProfileForm, string>>;

export function toProfileForm(profile: StudentProfile): ProfileForm {
  return {
    name: profile.name,
    educational_level: profile.educational_level ?? '',
    interests: profile.interests?.join('\n') ?? '',
    learning_goals: profile.learning_goals ?? '',
    preferred_difficulty: profile.preferred_difficulty ?? '',
    daily_learning_target: profile.daily_learning_target?.toString() ?? '',
  };
}

export function buildProfileUpdate(form: ProfileForm, original: ProfileForm) {
  const update: ProfileUpdate = {};
  const errors: ProfileErrors = {};
  const length = (value: string) => Array.from(value).length;

  if (form.name !== original.name) {
    const name = form.name.trim();
    if (length(name) < 2 || length(name) > 120) errors.name = 'Enter a full name between 2 and 120 characters.';
    else update.name = name;
  }
  if (form.educational_level !== original.educational_level) {
    const level = form.educational_level.trim();
    if (length(level) > 120) errors.educational_level = 'Use up to 120 characters.';
    else update.educational_level = level || null;
  }
  if (form.interests !== original.interests) {
    const interests = form.interests.split(/\r?\n/).map(interest => interest.trim()).filter(Boolean);
    if (interests.length > 20 || interests.some(interest => length(interest) > 80)) {
      errors.interests = 'Enter up to 20 interests with no more than 80 characters per line.';
    } else update.interests = interests.length ? interests : null;
  }
  if (form.learning_goals !== original.learning_goals) {
    const goals = form.learning_goals.trim();
    if (length(goals) > 2000) errors.learning_goals = 'Use up to 2,000 characters.';
    else update.learning_goals = goals || null;
  }
  if (form.preferred_difficulty !== original.preferred_difficulty) {
    update.preferred_difficulty = form.preferred_difficulty || null;
  }
  if (form.daily_learning_target !== original.daily_learning_target) {
    const raw = form.daily_learning_target.trim();
    const target = Number(raw);
    if (raw && (!/^\d+$/.test(raw) || target < 1 || target > 1440)) {
      errors.daily_learning_target = 'Enter a whole number from 1 to 1,440.';
    } else update.daily_learning_target = raw ? target : null;
  }
  for (const field of ['name', 'educational_level', 'interests', 'learning_goals'] as const) {
    if (form[field] !== original[field] && form[field].includes(String.fromCharCode(0))) {
      errors[field] = 'Remove any null characters.';
    }
  }
  return { update, errors };
}
