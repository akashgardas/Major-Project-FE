import type { CoursePreferences } from '../types/course';

type Attempt = { fingerprint: string; key: string };

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createCourseAttempt<T extends object = CoursePreferences>(studentId: string,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, scope = 'course-creation') {
  const storageKey = `learnsphere:${scope}:${studentId}`;
  let attempt: Attempt | undefined;

  // For plain HTTP development origins, keep retries in memory without persisting the payload.
  if (!crypto.subtle) storage = undefined;
  return {
    async keyFor(preferences: T) {
      const serialized = JSON.stringify(preferences);
      const fingerprint = crypto.subtle
        ? hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))))
        : serialized;
      if (attempt?.fingerprint === fingerprint) return attempt.key;
      try {
        const saved = JSON.parse(storage?.getItem(storageKey) ?? 'null');
        if (saved?.fingerprint === fingerprint && typeof saved.key === 'string' &&
            /^[a-zA-Z0-9._-]{1,128}$/.test(saved.key)) {
          attempt = { fingerprint, key: saved.key };
          return attempt.key;
        }
      } catch {
        // The in-memory attempt still covers retry when storage is unavailable.
      }
      attempt = { fingerprint, key: hex(crypto.getRandomValues(new Uint8Array(16))) };
      try {
        storage?.setItem(storageKey, JSON.stringify(attempt));
      } catch {
        // Keep the key in memory until the request succeeds.
      }
      return attempt.key;
    },
    finish(key: string) {
      if (attempt?.key !== key) return;
      attempt = undefined;
      try {
        if (JSON.parse(storage?.getItem(storageKey) ?? 'null')?.key === key) storage?.removeItem(storageKey);
      } catch {
        // Persistence is optional for the idempotency key.
      }
    },
  };
}
