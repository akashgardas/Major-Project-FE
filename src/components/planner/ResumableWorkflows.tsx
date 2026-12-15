import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStudent } from '../../contexts/authContext';
import { plannerApi } from '../../services/api';
import { isResumable, plannerLink, recentWorkflowIds } from '../../services/plannerLinks';
import type { Workflow } from '../../types/planner';
import { workflowLabels } from '../../types/planner';

export function ResumableWorkflows() {
  const { id } = useStudent();
  return <RecentPlans key={id} studentId={id} />;
}

function RecentPlans({ studentId }: { studentId: string }) {
  const [ids] = useState(() => recentWorkflowIds(studentId));
  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  useEffect(() => {
    if (!ids.length) return;
    const controller = new AbortController();
    void Promise.allSettled(ids.map(id => plannerApi.get(id, controller.signal))).then(results => {
      if (!controller.signal.aborted) {
        setWorkflows(results.flatMap(result => result.status === 'fulfilled' && isResumable(result.value.status) ? [result.value] : []));
      }
    });
    return () => controller.abort();
  }, [ids]);

  if (!ids.length || workflows?.length === 0) return null;
  return <section aria-label="Resumable learning plans" className="rounded-xl border border-border-subtle bg-surface-card p-5">
    <h2 className="font-headline-sm text-lg font-bold">Resumable learning plans</h2>
    {workflows ? <ul className="mt-2 divide-y divide-border-subtle">
      {workflows.map(workflow => <li key={workflow.id}>
        <Link className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm hover:underline" to={plannerLink(workflow.id)}>
          <span className="wrap-break-word font-semibold">{workflow.topic}</span>
          <span className="text-text-secondary">{workflowLabels[workflow.status]}</span>
        </Link>
      </li>)}
    </ul> : <p role="status" className="mt-2 text-sm text-text-secondary">Checking your recent plans…</p>}
  </section>;
}
