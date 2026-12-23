import { ArrowRight, BookOpen, CalendarCheck, ClipboardCheck, GraduationCap, Layers, MessageCircle, Plus, Route, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../ui/LoadingState';
import type { DashboardSummary } from '../../types/dashboard';
import type { DashboardAction } from './dashboardData';
import { greeting } from './dashboardData';
import { quickActions } from './dashboardLinks';
import { dashboardPanel, sectionHeading } from './DashboardSections';

const actionIcons = { quiz: CalendarCheck, course: BookOpen, revision: Target, lesson: Layers, plan: Route, tutor: MessageCircle, create: Plus };
const actionTones = { quiz: 'copper', course: 'blue', revision: 'terracotta', lesson: 'sage', plan: 'blue', tutor: 'sage', create: 'copper' };

export function DashboardWelcome({ name, recommendation, now }: { name: string; recommendation: DashboardAction; now?: Date }) {
  return <header className="dash-welcome"><div className="min-w-0"><h1 className="font-headline-xl font-bold tracking-tight wrap-break-word">{greeting(name, now)}</h1><p className="mt-2 dash-welcome-copy wrap-break-word">{recommendation.description}</p><Link to={recommendation.to} className="dash-welcome-action mt-4">{recommendation.title}<ArrowRight size={19} aria-hidden="true" /></Link></div><div className="dash-welcome-art" aria-hidden="true"><span className="dash-welcome-notes"><span /><span /><span /></span><span className="dash-welcome-book"><BookOpen strokeWidth={1.4} size={68} /></span><span className="dash-welcome-cap"><GraduationCap strokeWidth={1.6} size={32} /></span></div></header>;
}

function ActionRow({ item }: { item: DashboardAction }) {
  const Icon = actionIcons[item.kind];
  return <li><Link to={item.to} className="dash-task"><span className="dash-icon" data-tone={actionTones[item.kind]}><Icon size={20} aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="font-semibold">{item.title}</p><p className="text-sm text-text-secondary wrap-break-word">{item.description}</p></div><ArrowRight size={17} className="shrink-0 text-text-secondary" aria-hidden="true" /></Link></li>;
}

export function TodayLearning({ actions, pending = false, plansPending = false, unavailable = false, plansUnavailable = false, retryPlans }: { actions: DashboardAction[]; pending?: boolean; plansPending?: boolean; unavailable?: boolean; plansUnavailable?: boolean; retryPlans?: () => void }) {
  const regular = actions.filter(item => item.kind !== 'plan');
  const plans = actions.filter(item => item.kind === 'plan');
  return <section className={dashboardPanel} aria-labelledby="today-learning"><div className="dash-section-header"><div><h2 className={sectionHeading} id="today-learning">Today’s learning</h2><p className="text-sm text-text-secondary">Next steps from your saved activity.</p></div></div>
    {regular.length > 0 && <ul className="dash-task-list">{regular.map(item => <ActionRow key={item.to} item={item} />)}</ul>}
    {plans.length > 0 && <section aria-label="Resumable learning plans" className="dash-resumable"><h3 className="text-sm font-semibold">Resumable learning plans</h3><ul className="dash-task-list">{plans.map(item => <ActionRow key={item.to} item={item} />)}</ul></section>}
    {plansPending && <LoadingState>Checking your recent learning plans</LoadingState>}
    {pending && !regular.length && !plans.length && <LoadingState>Checking your saved learning activity</LoadingState>}
    {plansUnavailable && <div role="alert" className="dash-error-state"><span className="text-sm">Some recent learning plans could not be loaded.</span>{retryPlans && <button type="button" className="dash-text-link font-semibold" onClick={retryPlans}>Retry plans</button>}</div>}
    {unavailable && <p className="mt-3 text-xs text-text-secondary">Some learning activity is unavailable. Use the retry controls in the related sections.</p>}
    {!actions.length && !pending && !plansPending && !unavailable && !plansUnavailable && <div className="dash-section-empty"><BookOpen size={28} className="text-copper" aria-hidden="true" /><p className="font-semibold">Choose your next step</p><p className="text-sm text-text-secondary">Start a course, explore a question with Tutor or set a daily practice challenge.</p><Link className="dash-text-link font-semibold" to="/learning">Explore My Learning <ArrowRight size={16} aria-hidden="true" /></Link></div>}
  </section>;
}

const quickIcons = { tutor: MessageCircle, assessment: ClipboardCheck, quiz: CalendarCheck, course: BookOpen, planner: Route };
export function DashboardQuickActions({ summary }: { summary: DashboardSummary | null }) {
  return <section aria-labelledby="dashboard-quick-heading"><h2 id="dashboard-quick-heading" className={`${sectionHeading} mb-3`}>Learning tools</h2><nav aria-label="Quick actions" className="dash-quick-grid">{quickActions.map(item => { const Icon = quickIcons[item.icon]; return <Link key={item.to} to={item.to} className="dash-quick-card" data-tone={item.icon === 'assessment' ? 'terracotta' : actionTones[item.icon === 'planner' ? 'plan' : item.icon]}><span className="dash-quick-top"><span className="dash-icon"><Icon size={23} aria-hidden="true" /></span><ArrowRight size={17} className="text-text-secondary" aria-hidden="true" /></span><h3 className="font-bold">{item.title}</h3><p className="text-sm text-text-secondary">{item.description}</p>{item.icon === 'tutor' && summary && <p className="dash-quick-meta">{summary.tutor_conversations} Tutor {summary.tutor_conversations === 1 ? 'conversation' : 'conversations'} · {summary.uploaded_documents} study {summary.uploaded_documents === 1 ? 'document' : 'documents'}</p>}</Link>; })}</nav></section>;
}
