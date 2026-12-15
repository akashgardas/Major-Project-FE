import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { plannerAssessmentLink, plannerChallengeLink } from '../../services/plannerLinks';
import { workflowKinds, workflowLabels } from '../../types/planner';
import type { PlanStep, StepStatus, ToolName, Workflow } from '../../types/planner';
import type { CreateChallenge } from '../../types/dailyQuiz';

const stepLabels: Record<StepStatus, string> = {
  planned: 'Pending', running: 'In progress', awaiting_approval: 'Approval needed', awaiting_student: 'Waiting for submission',
  completed: 'Completed', failed: 'Failed', skipped: 'Skipped',
};

const toolLabels: Record<ToolName, string> = {
  get_student_context: 'Review learning preferences',
  get_learning_performance: 'Analyze learning performance',
  retrieve_documents: 'Find study material',
  generate_explanation: 'Explain the topic',
  generate_assessment: 'Create a diagnostic assessment',
  get_assessment_results: 'Analyze diagnostic results',
  recommend_daily_challenge: 'Recommend daily practice',
  create_daily_challenge: 'Create a daily challenge',
};

const plannerTextLink = 'font-semibold underline decoration-copper decoration-2 underline-offset-4 hover:text-copper';

function WeakTopics({ topics }: { topics: string[] }) {
  return topics.length > 0 && (
    <div>
      <p className="font-semibold text-text-primary">Subtopics to review</p>
      <ul className="list-disc pl-5">{topics.map(topic => <li key={topic}>{topic}</li>)}</ul>
    </div>
  );
}

function ChallengeProposal({ proposal }: { proposal: CreateChallenge }) {
  return <p>{proposal.topic} · {proposal.duration_days} days · {proposal.questions_per_day} questions per day · <span className="capitalize">{proposal.difficulty}</span>{proposal.timezone && ` · ${proposal.timezone}`}</p>;
}

function StepResult({ step, workflowId }: { step: PlanStep; workflowId: string }) {
  if (!step.result) {
    if (step.status !== 'awaiting_approval') return null;
    if (step.id === 'generate_assessment') return <p>{step.arguments.topic} · {step.arguments.question_count} questions · <span className="capitalize">{step.arguments.difficulty}</span></p>;
    if (step.id === 'create_daily_challenge') return <ChallengeProposal proposal={step.arguments} />;
    return null;
  }
  switch (step.id) {
    case 'get_student_context': {
      const { preferences, recent_turns } = step.result;
      const values = [
        preferences.educational_level,
        preferences.interests.join(', '),
        preferences.learning_goal,
        preferences.preferred_difficulty && `Preferred difficulty: ${preferences.preferred_difficulty}`,
        recent_turns > 0 ? `${recent_turns} recent Tutor messages` : null,
      ].filter(Boolean);
      return <p>{values.length ? values.join(' · ') : 'No relevant learning preferences or Tutor messages were found.'}</p>;
    }
    case 'get_learning_performance':
      return <>
        {step.result.recent_performance.length ? (
          <ul className="list-disc pl-5">
            {step.result.recent_performance.map((entry, index) => <li key={index}>{entry.topic} · {entry.accuracy}% accuracy</li>)}
          </ul>
        ) : <p>No recent assessment scores were found for this topic.</p>}
        <WeakTopics topics={step.result.weak_subtopics} />
      </>;
    case 'retrieve_documents':
      return <p>{step.result.sources.length ? `Retrieved references ${step.result.sources.map(source => `[${source.reference}]`).join(', ')}.` : 'No relevant references were retrieved.'}</p>;
    case 'generate_explanation':
      return <div className="tutor-markdown wrap-break-word text-text-primary"><ReactMarkdown disallowedElements={['img']} remarkPlugins={[remarkGfm]}>{step.result.text}</ReactMarkdown></div>;
    case 'generate_assessment':
      return <Link to={plannerAssessmentLink(step.result.id, workflowId)} className={plannerTextLink}>Open diagnostic assessment</Link>;
    case 'get_assessment_results':
      return <>
        {step.result.assessment.accuracy !== null && <p>Diagnostic accuracy: {step.result.assessment.accuracy}%</p>}
        <WeakTopics topics={step.result.weak_subtopics} />
        <Link to={plannerAssessmentLink(step.result.assessment.id, workflowId)} className={plannerTextLink}>Review assessment results</Link>
      </>;
    case 'recommend_daily_challenge':
      return <>
        <ChallengeProposal proposal={step.result.proposed_challenge} />
        <WeakTopics topics={step.result.focus_subtopics} />
        {step.result.active_challenge_id && <Link className={plannerTextLink} to={plannerChallengeLink(step.result.active_challenge_id)}>Open your active challenge</Link>}
      </>;
    case 'create_daily_challenge':
      return <Link to={plannerChallengeLink(step.result.id)} className={plannerTextLink}>Open daily challenge</Link>;
  }
}

export function WorkflowDetails({ workflow }: { workflow: Workflow }) {
  const current = workflow.current_step;
  return (
    <section className="space-y-5 rounded-xl border border-border-subtle bg-surface-card p-5 sm:p-6" aria-labelledby="plan-heading">
      <header>
        <p className="text-sm font-semibold text-text-secondary">{workflowKinds[workflow.workflow_type]}</p>
        <h2 id="plan-heading" className="mt-1 wrap-break-word font-headline-lg text-2xl font-bold">{workflow.topic}</h2>
        <p className="mt-2 wrap-break-word text-sm text-text-secondary">{workflow.objective}</p>
        <p role="status" className="mt-3 text-sm font-semibold">{workflowLabels[workflow.status]} · {workflow.completed_actions.length} {workflow.completed_actions.length === 1 ? 'step' : 'steps'} completed</p>
      </header>
      {workflow.errors.length > 0 && <ul role="alert" className="rounded-lg bg-error-container p-3 text-sm text-error">
        {workflow.errors.map((error, index) => <li key={index}>{error.message}</li>)}
      </ul>}
      {workflow.status === 'expired' && <p className="text-sm text-text-secondary">This plan has expired. Start a new plan to continue.</p>}
      <ol aria-label="Workflow steps" className="divide-y divide-border-subtle border-y border-border-subtle">
        {workflow.plan.map(step => (
          <li key={step.id} aria-current={step.id === current ? 'step' : undefined} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3 py-4">
            <span aria-hidden="true" className={`mt-1.5 size-2.5 rounded-full border ${step.status === 'completed' || step.id === current ? 'border-copper bg-copper' : 'border-border-subtle'}`} />
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-semibold">{toolLabels[step.id]}</h3>
                <span className="text-sm text-text-secondary">{stepLabels[step.status]}{step.id === current && ' · Current step'}</span>
              </div>
              {(!step.result || step.id === 'generate_assessment') && <p className="text-sm text-text-secondary">{step.description}</p>}
              <div className="space-y-2 wrap-break-word text-sm text-text-secondary"><StepResult step={step} workflowId={workflow.id} /></div>
            </div>
          </li>
        ))}
      </ol>
      {workflow.recommendations.length > 0 && <section aria-label="Recommendations">
        <h3 className="font-semibold">Recommendations</h3>
        <ul className="mt-2 list-disc space-y-1 wrap-break-word pl-5 text-sm text-text-secondary">
          {workflow.recommendations.map((recommendation, index) => <li key={index}>{recommendation}</li>)}
        </ul>
      </section>}
    </section>
  );
}
