import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { primary, secondary, input } from '../components/dailyQuiz/styles';
import { ResumableWorkflows } from '../components/planner/ResumableWorkflows';
import { WorkflowDetails } from '../components/planner/WorkflowDetails';
import { useStudent } from '../contexts/authContext';
import { plannerApi } from '../services/api';
import { hasApiStatus, notificationRefreshEvent } from '../services/dailyQuizApi';
import { isResumable, isWorkflowId, plannerLink, rememberWorkflow } from '../services/plannerLinks';
import { workflowKinds } from '../types/planner';
import type { ApprovalStepId, Workflow, WorkflowKind } from '../types/planner';

type Operation = 'load' | 'create' | 'approve' | 'resume' | 'cancel';
const pendingText: Record<Operation, string> = {
  load: 'Loading workflow…', create: 'Building your learning plan…', approve: 'Applying your approval…',
  resume: 'Checking for assessment results…', cancel: 'Cancelling workflow…',
};
const approvalLabels: Record<ApprovalStepId, string> = {
  generate_assessment: 'Approve and create assessment',
  create_daily_challenge: 'Approve and create daily challenge',
};

function requestError(error: unknown, operation: Operation) {
  if (hasApiStatus(error, 401)) return 'Your session has expired. Sign in to open your plans.';
  if (hasApiStatus(error, 404)) return 'This plan is unavailable for the signed-in account.';
  if (hasApiStatus(error, 429)) return 'Too many requests. Wait a moment before trying again.';
  if (hasApiStatus(error, 502) || hasApiStatus(error, 503) || hasApiStatus(error, 504)) {
    return 'The learning service is temporarily unavailable. Try again shortly.';
  }
  if (hasApiStatus(error, 409)) return operation === 'create' && error instanceof Error
    ? error.message : 'This action conflicts with the latest workflow state. Review the current step before trying again.';
  if (hasApiStatus(error, 422)) return 'Check your learning objective and topic before trying again.';
  if (error instanceof TypeError) return 'Could not reach the server. Check your connection and try again.';
  return 'The request could not be completed. Please try again.';
}

export function LearningPlanner() {
  const { id } = useStudent();
  const [params] = useSearchParams();
  const workflowId = params.get('workflow');
  return <PlannerWorkspace key={JSON.stringify([id, workflowId])} studentId={id} workflowId={workflowId} />;
}

function PlannerWorkspace({ studentId, workflowId }: { studentId: string; workflowId: string | null }) {
  const navigate = useNavigate();
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [busy, setBusy] = useState<Operation | null>(isWorkflowId(workflowId) ? 'load' : null);
  const [error, setError] = useState(workflowId !== null && !isWorkflowId(workflowId) ? 'This plan link is invalid.' : '');
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);

  const run = useCallback(async (operation: Operation, action: (signal: AbortSignal) => Promise<Workflow>) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(operation);
    setError('');
    setNotice('');
    try {
      const next = await action(controller.signal);
      if (controller.signal.aborted) return;
      rememberWorkflow(studentId, next.id);
      setWorkflow(next);
      if (operation === 'create') void navigate(plannerLink(next.id), { replace: true });
      if (operation === 'resume' && next.status === 'awaiting_student') {
        setNotice('Submit the diagnostic assessment before continuing this plan.');
      }
      if (operation === 'approve' && next.completed_actions.includes('create_daily_challenge')) {
        window.dispatchEvent(new Event(notificationRefreshEvent));
      }
    } catch (failure) {
      if (controller.signal.aborted || (failure instanceof Error && failure.name === 'AbortError')) return;
      setError(requestError(failure, operation));
      if (operation !== 'create' && operation !== 'load' && workflowId && hasApiStatus(failure, 409)) {
        try {
          const current = await plannerApi.get(workflowId, controller.signal);
          if (!controller.signal.aborted) setWorkflow(current);
        } catch {
          // Keep the conflict message and let the student refresh explicitly.
        }
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setBusy(null);
      }
    }
  }, [navigate, studentId, workflowId]);

  const load = useCallback(() => {
    if (isWorkflowId(workflowId)) void run('load', signal => plannerApi.get(workflowId, signal));
  }, [run, workflowId]);

  useEffect(() => {
    const initial = window.setTimeout(load, 0);
    return () => {
      window.clearTimeout(initial);
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  useEffect(() => {
    if (workflow?.status !== 'running' || busy || error) return;
    const timer = window.setTimeout(load, 3000);
    return () => window.clearTimeout(timer);
  }, [workflow, busy, error, load]);

  function approve(id: ApprovalStepId) {
    if (workflow?.status !== 'awaiting_approval' || !workflow.pending_approvals.includes(id)) return;
    const step = workflow.plan.find(item => item.id === id);
    if (step?.permission !== 'student_approval' || step.status !== 'awaiting_approval') return;
    void run('approve', signal => plannerApi.approve(workflow.id, id, signal));
  }

  return (
    <div className="mx-auto max-w-[1050px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">Learning Planner</h1>
          <p className="mt-2 text-sm text-text-secondary sm:text-base">Set a learning objective and follow the next steps at your pace.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={secondary} to="/learning">My Learning</Link>
          {workflowId !== null && <Link className={secondary} to="/learning/planner">New plan</Link>}
        </div>
      </header>
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error-container p-3 text-sm text-error">
        <p>{error}</p>
        {isWorkflowId(workflowId) && <button type="button" className={secondary} disabled={busy !== null} onClick={load}>Refresh plan</button>}
      </div>}
      {busy && <p role="status" className="text-sm text-text-secondary">{pendingText[busy]}</p>}

      {workflowId === null && <>
        <PlanForm disabled={busy !== null} onCreate={(objective, workflow_type, topic) => void run('create', signal =>
          plannerApi.create({ objective, workflow_type, ...(topic ? { topic } : {}) }, signal))} />
        <ResumableWorkflows />
      </>}
      {workflow && workflowId !== null && <>
        <WorkflowDetails workflow={workflow} />
        {isResumable(workflow.status) && (
          <section aria-label="Workflow actions" className="space-y-3 rounded-xl border border-border-subtle bg-surface-card p-5">
            {workflow.status === 'awaiting_approval' && <p className="text-sm text-text-secondary">Review the proposed action above. It requires your approval.</p>}
            {workflow.status === 'awaiting_student' && <p className="text-sm text-text-secondary">Open the diagnostic above, submit your answers, then continue here.</p>}
            {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
            <div className="flex flex-wrap gap-3">
              {workflow.status === 'awaiting_approval' && workflow.pending_approvals.flatMap(id =>
                id === 'generate_assessment' || id === 'create_daily_challenge'
                  ? [<button key={id} type="button" className={primary} disabled={busy !== null} onClick={() => approve(id)}>{approvalLabels[id]}</button>]
                  : [],
              )}
              {workflow.status === 'awaiting_student' && <button type="button" className={primary} disabled={busy !== null}
                onClick={() => void run('resume', signal => plannerApi.resume(workflow.id, signal))}>Continue plan</button>}
              <button type="button" className={secondary} disabled={busy !== null}
                onClick={() => {
                  if (!request.current && window.confirm('Cancel this learning plan? Any created assessment or challenge will remain available.')) {
                    void run('cancel', signal => plannerApi.cancel(workflow.id, signal));
                  }
                }}>Cancel plan</button>
            </div>
          </section>
        )}
      </>}
    </div>
  );
}

function PlanForm({ disabled, onCreate }: {
  disabled: boolean;
  onCreate: (objective: string, kind: WorkflowKind, topic: string) => void;
}) {
  const [objective, setObjective] = useState('');
  const [kind, setKind] = useState<WorkflowKind>('personalized_action_plan');
  const [topic, setTopic] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!disabled && objective.trim()) onCreate(objective.trim(), kind, topic.trim());
  }
  return (
    <form onSubmit={submit} className="rounded-xl border border-border-subtle bg-surface-card p-5 sm:p-6">
      <fieldset disabled={disabled} className="space-y-4">
        <label htmlFor="planner-objective" className="block font-semibold">Learning objective</label>
        <textarea id="planner-objective" className={input} value={objective} onChange={e => setObjective(e.target.value)}
          rows={3} maxLength={600} required placeholder="I want to get better at balancing chemical equations." />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Plan focus
            <select value={kind} className={input} onChange={event => setKind(event.target.value as WorkflowKind)}>
              {Object.entries(workflowKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Topic <span className="font-normal text-text-secondary">(optional)</span>
            <input className={input} value={topic} maxLength={300} onChange={event => setTopic(event.target.value)} />
          </label>
        </div>
        <button type="submit" className={primary} disabled={!objective.trim() || disabled}>Generate plan</button>
      </fieldset>
    </form>
  );
}
