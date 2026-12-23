import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, History } from 'lucide-react';
import { useStudent } from '../../contexts/authContext';
import { plannerApi } from '../../services/api';
import { isResumable, plannerLink, recentWorkflowIds } from '../../services/plannerLinks';
import type { Workflow } from '../../types/planner';
import { workflowLabels } from '../../types/planner';
import { LoadingState } from '../ui/LoadingState';
import { filterPlans, workflowProgress } from './plannerPresentation';

export function ResumableWorkflows() {
  const { id } = useStudent();
  return <RecentPlans key={id} studentId={id} />;
}

function RecentPlans({ studentId }: { studentId: string }) {
  const [ids] = useState(() => recentWorkflowIds(studentId));
  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  useEffect(() => {
    if (!ids.length) return;
    const controller = new AbortController();
    void Promise.allSettled(ids.map(id => plannerApi.get(id, controller.signal))).then(results => {
      if (!controller.signal.aborted) setWorkflows(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
    });
    return () => controller.abort();
  }, [ids]);
  if (!ids.length) return null;
  const filtered = filterPlans(workflows ?? [], search, status);
  return <section aria-label="Resumable learning plans" className="planner-history">
    <h2><History size={22} />Recent learning plans</h2>
    <p className="text-sm text-text-secondary">Up to five plans remembered in this browser for your account.</p>
    {!workflows ? <LoadingState>Checking your recent plans</LoadingState> : <>
      <div className="planner-history-filters"><input aria-label="Search plans" placeholder="Search objectives or topics" value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Filter plans" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option>{Object.entries(workflowLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      {!filtered.length && <p className="text-sm text-text-secondary">{workflows.length ? 'No plans match the selected filters.' : 'No remembered plans could be retrieved.'}</p>}
      <div className="planner-history-grid">{filtered.map(workflow => {
        const progress = workflowProgress(workflow);
        return <article key={workflow.id} className="planner-history-card">
          <span className="workflow-status" data-status={workflow.status}>{workflowLabels[workflow.status]}</span>
          <h3>{workflow.topic}</h3><p>{workflow.objective}</p>
          <small>{new Date(workflow.created_at).toLocaleDateString()} · {progress.completed}/{progress.total} steps</small>
          <Link to={plannerLink(workflow.id)}>{isResumable(workflow.status) ? 'Resume plan' : 'View plan'}<ArrowRight size={17} /></Link>
        </article>;
      })}</div>
    </>}
  </section>;
}
