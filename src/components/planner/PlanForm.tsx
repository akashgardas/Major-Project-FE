import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, Compass, Lightbulb, Search, Target } from 'lucide-react';
import { input, primary } from '../dailyQuiz/styles';
import { coursesApi, api } from '../../services/api';
import { dashboardApi } from '../../services/dashboardApi';
import { workflowKinds } from '../../types/planner';
import type { WorkflowKind } from '../../types/planner';
import type { StudentProfile } from '../../types/student';
import { objectiveSuggestions, workflowDescriptions } from './plannerPresentation';

const icons = {
  personalized_action_plan: Compass, understand_concept: BookOpen, improve_topic: Target,
  identify_weak_subtopics: Search, recommend_diagnostic_assessment: ClipboardCheck, recommend_daily_challenge: CalendarDays,
};

export function PlanForm({ disabled, onCreate }: {
  disabled: boolean; onCreate: (objective: string, kind: WorkflowKind, topic: string) => void;
}) {
  const [objective, setObjective] = useState('');
  const [kind, setKind] = useState<WorkflowKind>('personalized_action_plan');
  const [topic, setTopic] = useState('');
  const [context, setContext] = useState<{ subject?: string; weak?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([
      coursesApi.list(20, 0, controller.signal),
      api.request<StudentProfile>('/api/v1/students/me', { signal: controller.signal }),
      dashboardApi.performance(controller.signal),
    ]).then(([courses, profile, performance]) => {
      if (controller.signal.aborted) return;
      const subject = courses.status === 'fulfilled' ? courses.value.find(course => course.status === 'active')?.subject : undefined;
      setContext({ subject: subject || (profile.status === 'fulfilled' ? profile.value.interests?.[0] : undefined),
        weak: performance.status === 'fulfilled' ? performance.value.weak_subtopics?.[0]?.subtopic : undefined });
    });
    return () => controller.abort();
  }, []);
  return <form className="planner-form" onSubmit={event => {
    event.preventDefault();
    if (!disabled && objective.trim()) onCreate(objective.trim(), kind, topic.trim());
  }}>
    <fieldset disabled={disabled} className="planner-form-body">
      <section>
        <h2>What would you like to achieve?</h2>
        <label htmlFor="planner-objective" className="block font-semibold mt-4">Learning objective</label>
        <textarea id="planner-objective" className={input} value={objective} onChange={event => setObjective(event.target.value)}
          rows={3} maxLength={600} required placeholder="Describe what you want to learn, revise or practice." />
        <div className="planner-suggestions">
          <p><Lightbulb size={17} /> Suggested objectives</p>
          {objectiveSuggestions(context.subject, context.weak).map(suggestion => <button type="button" key={suggestion.kind}
            onClick={() => { setObjective(suggestion.objective); setKind(suggestion.kind); setTopic(suggestion.topic); }}>
            {suggestion.label}{suggestion.topic && <small>{suggestion.topic}</small>}
          </button>)}
        </div>
        <label className="block font-semibold mt-5">Topic <span className="font-normal text-text-secondary">(optional)</span>
          <input className={input} value={topic} maxLength={300} onChange={event => setTopic(event.target.value)} placeholder="Specify a topic for your plan" />
        </label>
      </section>
      <fieldset className="planner-choices">
        <legend>Choose your plan focus</legend>
        <div className="planner-choice-grid">
          {(Object.keys(workflowKinds) as WorkflowKind[]).map(value => {
            const Icon = icons[value];
            return <label key={value} className="planner-choice" data-selected={kind === value}>
              <input type="radio" name="planner-focus" value={value} checked={kind === value} onChange={() => setKind(value)} />
              <span className="planner-choice-icon"><Icon size={21} /></span>
              <span><strong>{workflowKinds[value]}</strong><small>{workflowDescriptions[value]}</small></span>
            </label>;
          })}
        </div>
      </fieldset>
      <div className="planner-form-footer"><div><strong>{workflowKinds[kind]}</strong><p>Review your plan and approve any actions that require your permission.</p></div>
        <button type="submit" className={primary} disabled={!objective.trim() || disabled}>Generate plan <ArrowRight size={18} /></button>
      </div>
    </fieldset>
  </form>;
}
