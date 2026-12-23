import '../components/planner/planner.css';
import { BookOpen, Route, ShieldCheck, ClipboardCheck } from 'lucide-react';
import { PlanForm } from '../components/planner/PlanForm';
import { LoadingState } from '../components/ui/LoadingState';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { primary, secondary } from '../components/dailyQuiz/styles';
import { ResumableWorkflows } from '../components/planner/ResumableWorkflows';
import { WorkflowDetails } from '../components/planner/WorkflowDetails';
import { useStudent } from '../contexts/authContext';
import { plannerApi } from '../services/api';
import { hasApiStatus, notificationRefreshEvent } from '../services/dailyQuizApi';
import { isResumable, isWorkflowId, plannerAssessmentLink, plannerLink, rememberWorkflow } from '../services/plannerLinks';
import type { ApprovalStepId, Workflow } from '../types/planner';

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
    <div className="planner-workspace mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="planner-banner" data-workflow={workflowId !== null}><div><h1>Learning Planner</h1><p>Build a personalized strategy, review your learning evidence and work through the next steps at your pace.</p><div className="planner-banner-actions"><Link to="/learning"><BookOpen size={17} />My Learning</Link>{workflowId !== null && <Link to="/learning/planner">New plan</Link>}</div></div><span className="planner-banner-art" aria-hidden="true"><Route size={70} strokeWidth={1.3} /><BookOpen size={32} strokeWidth={1.4} /></span></header>
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error-container p-3 text-sm text-error">
        <p>{error}</p>
        {isWorkflowId(workflowId) && <button type="button" className={secondary} disabled={busy !== null} onClick={load}>Refresh plan</button>}
      </div>}
      {busy && <div className="planner-loading"><Route size={28} aria-hidden="true" /><LoadingState variant="panel">{pendingText[busy]}</LoadingState></div>}

      {workflowId === null && <>
        <PlanForm disabled={busy !== null} onCreate={(objective, workflow_type, topic) => void run('create', signal =>
          plannerApi.create({ objective, workflow_type, ...(topic ? { topic } : {}) }, signal))} />
        <ResumableWorkflows />
      </>}
      {workflow && workflowId !== null && <>
        <WorkflowDetails workflow={workflow}>
        {isResumable(workflow.status) && (
          <section aria-label="Workflow actions" className="planner-action-panel" data-status={workflow.status}>
            {workflow.status === 'awaiting_approval' && <><h3><ShieldCheck size={22} />Your approval is required</h3><p>Review the proposed action before approving creation.</p>{workflow.plan.filter(step => step.status === 'awaiting_approval' && workflow.pending_approvals.includes(step.id) && step.permission === 'student_approval').map(step => step.id === 'generate_assessment' ? <div className="planner-approval-summary" key={step.id}><strong>{step.arguments.topic}</strong><p>{step.arguments.question_count} questions · {step.arguments.difficulty}</p></div> : step.id === 'create_daily_challenge' ? <div className="planner-approval-summary" key={step.id}><strong>{step.arguments.topic}</strong><p>{step.arguments.duration_days} days · {step.arguments.questions_per_day} questions/day · {step.arguments.difficulty}</p></div> : null)}</>}
            {workflow.status === 'awaiting_student' && <><h3><ClipboardCheck size={22} />Your turn</h3><p>Open the diagnostic, submit your answers, then continue here.</p>{workflow.student_participation && <Link className={secondary} to={plannerAssessmentLink(workflow.student_participation.assessment_id, workflow.id)}>Open assessment</Link>}</>}
            {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
            <div className="flex flex-wrap gap-3">
              {workflow.status === 'awaiting_approval' && workflow.pending_approvals.flatMap(id =>
                (id === 'generate_assessment' || id === 'create_daily_challenge') && workflow.plan.some(step => step.id === id && step.permission === 'student_approval' && step.status === 'awaiting_approval')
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
        </WorkflowDetails>
      </>}
    </div>
  );
}
