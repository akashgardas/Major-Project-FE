import { useEffect, useRef, useState } from 'react';
import { hasApiStatus } from '../../services/dailyQuizApi';

export function courseError(error: unknown, fallback: string) {
  if (hasApiStatus(error, 401)) return 'Sign in again to access your courses.';
  if (hasApiStatus(error, 429)) return 'Too many requests. Wait a moment and try again.';
  if (hasApiStatus(error, 409)) return (error as Error).message;
  if (hasApiStatus(error, 422)) return (error as Error).message;
  if (error instanceof TypeError) return 'The connection was interrupted. Check your connection and try again.';
  return fallback;
}

export function useCourseAction<T extends string>() {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function run(action: T, fallback: string, execute: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(action);
    setError(null);
    try {
      await execute(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) setError(courseError(failure, fallback));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  return { busy, error, run };
}
