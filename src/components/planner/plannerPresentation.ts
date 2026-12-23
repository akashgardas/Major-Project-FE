import type { Workflow, WorkflowKind } from '../../types/planner';

export const workflowDescriptions: Record<WorkflowKind, string> = {
  personalized_action_plan: 'Build a tailored study strategy using your learning context and recorded performance.',
  understand_concept: 'Explore a topic with an explanation grounded in your learning context.',
  improve_topic: 'Review a topic and identify the next steps for stronger understanding.',
  identify_weak_subtopics: 'Use available learning evidence to identify areas worth revising.',
  recommend_diagnostic_assessment: 'Review a proposed diagnostic assessment before creating it.',
  recommend_daily_challenge: 'Review a daily practice recommendation and approve challenge creation.',
};

export function objectiveSuggestions(subject?: string, weakTopic?: string) {
  const topic = subject?.trim().slice(0, 300) || '';
  const weak = weakTopic?.trim().slice(0, 300) || topic;
  return [
    { label: 'Learn a concept', kind: 'understand_concept', objective: topic ? 'Help me understand ' + topic : 'Help me understand a new concept', topic },
    { label: 'Revise weak topics', kind: 'identify_weak_subtopics', objective: weak ? 'Identify and revise my weak areas in ' + weak : 'Identify my weak subtopics and recommend revision priorities', topic: weak },
    { label: 'Prepare for an exam', kind: 'personalized_action_plan', objective: topic ? 'Create an exam preparation plan for ' + topic : 'Create a personalized exam preparation plan', topic },
    { label: 'Build daily practice', kind: 'recommend_daily_challenge', objective: topic ? 'Build a consistent daily practice routine for ' + topic : 'Recommend a consistent daily practice routine', topic },
  ] satisfies { label: string; kind: WorkflowKind; objective: string; topic: string }[];
}

export function workflowProgress(workflow: Workflow) {
  return { completed: workflow.plan.filter(step => step.status === 'completed').length, total: workflow.plan.length };
}

export function filterPlans(workflows: Workflow[], search: string, status: string) {
  const query = search.trim().toLowerCase();
  return workflows.filter(plan => (status === 'all' || plan.status === status) &&
    [plan.objective, plan.topic].some(text => text.toLowerCase().includes(query)));
}
