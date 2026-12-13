import { useEffect, useState } from 'react';

type Resource<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error' };

export function useDashboardResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ version: number; resource: Resource<T> }>();
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ version, resource: { status: 'ready', data } });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ version, resource: { status: 'error' } });
    });
    return () => controller.abort();
  }, [load, version]);

  const resource: Resource<T> = result?.version === version ? result.resource : { status: 'loading' };
  return { resource, retry: () => setVersion(current => current + 1) };
}
