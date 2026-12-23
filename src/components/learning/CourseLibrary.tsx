import { ArrowRight, Atom, BookOpen, Brain, ChartNoAxesCombined, Check, Circle, Code2, Database, GraduationCap, Globe, Layers, MoreHorizontal, Plus, Route, Sigma, Target, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { primary, secondary } from '../dailyQuiz/styles';
import { CourseProgress } from './CourseProgress';
import { courseLink, nextTopic, topicStatuses } from './courseView';
import { completedTopics, continueLink, libraryCounts, libraryCourseView, masteryKey, newCourseLink, previewTopics, resolvedProgress, subjectTheme } from './library';
import type { LibraryCourse, LibraryData, MasteryMap, SubjectSuggestion, SubjectTheme } from './library';

const subjectIcons = {
  programming: Code2, data: ChartNoAxesCombined, math: Sigma, psychology: Brain, web: Globe,
  database: Database, science: Atom, general: BookOpen,
};

export function SubjectVisual({ theme, large = false }: { theme: SubjectTheme; large?: boolean }) {
  const Icon = subjectIcons[theme];
  return <span className={`library-subject-visual${large ? ' library-subject-large' : ''}`} data-subject={theme} aria-hidden="true">
    <span className="library-visual-line" /><Icon size={large ? 46 : 25} strokeWidth={1.65} /><span className="library-visual-point" />
  </span>;
}

export function LibraryBanner() {
  return <header className="library-banner">
    <div className="min-w-0"><h1 className="font-headline-xl text-3xl font-bold tracking-tight sm:text-4xl">My Learning</h1><p className="mt-2 max-w-xl leading-relaxed text-[#dce6eb]">Your personal learning library. Pick up a saved roadmap, develop a new skill or plan your next study session.</p>
      <div className="mt-5 flex flex-wrap gap-3"><Link className="library-banner-primary" to="/learning/new"><Plus size={19} aria-hidden="true" />New course</Link><Link className="library-banner-secondary" to="/learning/planner"><Route size={19} aria-hidden="true" />Learning Planner</Link></div>
    </div>
    <div className="library-banner-art" aria-hidden="true"><span className="library-banner-paper"><span /><span /><span /></span><span className="library-banner-book"><BookOpen size={69} strokeWidth={1.3} /></span><span className="library-banner-cap"><GraduationCap size={33} strokeWidth={1.5} /></span></div>
  </header>;
}

export function LibraryOverview({ data, mastery, masteryLoading, masteryTotal, onCheckRemaining }: {
  data: LibraryData; mastery: MasteryMap; masteryLoading: boolean; masteryTotal: number; onCheckRemaining?: () => void;
}) {
  const counts = libraryCounts(data.rows);
  const unknown = data.rows.filter(row => row.course.status === 'active' && !resolvedProgress(row)).length;
  const completed = completedTopics(data.rows, data.learning);
  const checked = Object.values(mastery);
  const masterCount = checked.filter(status => status === 'mastered').length;
  const roadmapsAvailable = data.rows.every(row => row.roadmap !== null);
  const masteryComplete = roadmapsAvailable && checked.length === masteryTotal && !masteryLoading;
  const hasRemaining = checked.length < masteryTotal;
  const masteryDescription = masteryLoading
    ? `Checking saved topics: ${checked.length}/${masteryTotal} checked`
    : !data.rows.length ? 'No courses yet'
      : masteryComplete ? 'All saved topics checked'
        : masteryTotal ? `${checked.length}/${masteryTotal} ${roadmapsAvailable ? 'saved' : 'available'} topics checked`
          : 'Mastery unavailable';
  const metrics = [
    { label: 'Active courses', value: counts.Active, Icon: BookOpen, tone: 'blue', description: unknown ? `${unknown} with completion unavailable` : 'Unfinished, unarchived courses' },
    { label: 'Completed courses', value: counts.Completed, Icon: Trophy, tone: 'sage', description: unknown ? 'Confirmed completed courses' : 'Completed, unarchived courses' },
    { label: 'Completed topics', value: completed ?? '—', Icon: Check, tone: 'copper', description: completed === null ? 'Topic total unavailable' : 'Across all published courses' },
    { label: 'Mastered topics', value: masteryComplete || checked.length ? masterCount : '—', Icon: Target, tone: 'terracotta', description: masteryDescription },
  ];
  return <section aria-label="Learning overview" className="library-overview">
    {metrics.map(({ label, value, Icon, tone, description }) => <div className="library-metric" key={label}><span className="library-metric-icon" data-tone={tone}><Icon size={23} aria-hidden="true" /></span><div className="min-w-0"><p className="text-sm text-text-secondary">{label}</p><p className="text-2xl font-bold tabular-nums">{value}</p><p className="text-xs text-text-secondary mt-1">{description}</p>{label === 'Mastered topics' && hasRemaining && onCheckRemaining && !masteryLoading && <button type="button" className="library-text-link mt-2" onClick={onCheckRemaining}>Check all available topics</button>}</div></div>)}
  </section>;
}

function TopicPreview({ row, mastery }: { row: LibraryCourse; mastery: MasteryMap }) {
  const topics = previewTopics(row);
  if (!topics.length) return null;
  return <div className="library-topic-preview"><p className="text-xs font-semibold text-text-secondary">Saved roadmap preview</p><ul>{topics.map(topic => {
    const status = mastery[masteryKey(row.course.id, topic.id)];
    return <li key={topic.id}><span className="library-topic-dot" data-status={topic.status}>{topic.status === 'completed' ? <Check size={13} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" />}</span><span className="min-w-0 flex-1 wrap-break-word">{topic.title}<span className="block text-xs text-text-secondary">{topicStatuses[topic.status]}{status ? ` · ${status === 'mastered' ? 'Mastered' : status === 'developing' ? 'Developing mastery' : 'Insufficient mastery evidence'}` : ''}</span></span></li>;
  })}</ul></div>;
}

export function ContinueLearning({ row, mastery }: { row: LibraryCourse; mastery: MasteryMap }) {
  const next = row.roadmap ? nextTopic(row.roadmap) : undefined;
  return <section className="library-continue" aria-labelledby="library-continue-heading">
    <div className="library-continue-cover" data-subject={subjectTheme(row.course.subject)}><SubjectVisual theme={subjectTheme(row.course.subject)} large /></div>
    <div className="library-continue-main"><h2 id="library-continue-heading" className="text-sm font-semibold text-copper">Continue learning</h2><h3 className="mt-1 text-2xl font-bold tracking-tight wrap-break-word">{row.course.title}</h3>
      <p className="mt-2 text-sm text-text-secondary wrap-break-word">{next ? <>Next topic · <strong className="text-text-primary">{next.title}</strong></> : 'Open your saved roadmap to choose a topic.'}</p>
      {next && mastery[masteryKey(row.course.id, next.id)] === 'mastered' && <p className="mt-1 text-sm text-success-text">Assessment mastery achieved</p>}
      <div className="mt-4"><CourseProgress progress={resolvedProgress(row)} /></div>
      <Link className={`${primary} mt-5`} to={continueLink(row)}>Continue learning <ArrowRight size={18} aria-hidden="true" /></Link>
    </div>
    <div className="library-continue-topics"><TopicPreview row={row} mastery={mastery} />{!row.roadmap && <p className="text-sm text-text-secondary">Roadmap preview unavailable. Open the course to try again.</p>}<Link to={courseLink(row.course.id)} className="library-text-link">View roadmap <ArrowRight size={16} aria-hidden="true" /></Link></div>
  </section>;
}

function CourseActionMenu({ row, busy, onEdit, onStatus }: { row: LibraryCourse; busy: boolean; onEdit: () => void; onStatus: () => void }) {
  const close = (event: React.MouseEvent<HTMLButtonElement>) => {
    const menu = event.currentTarget.closest('details');
    menu?.querySelector('summary')?.focus();
    menu?.removeAttribute('open');
  };
  return <details className="library-action-menu" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); } }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
    <summary aria-label={`Course actions for ${row.course.title}`} title="Course actions"><MoreHorizontal size={22} aria-hidden="true" /></summary>
    <div className="library-menu-options"><button type="button" disabled={busy} onClick={event => { close(event); onEdit(); }}>Edit preferences</button><button type="button" disabled={busy} onClick={event => { close(event); onStatus(); }}>{row.course.status === 'archived' ? 'Resume course' : 'Archive'}</button></div>
  </details>;
}

export function LibraryCourseCard({ row, mastery, busy, onEdit, onStatus }: { row: LibraryCourse; mastery: MasteryMap; busy: boolean; onEdit: () => void; onStatus: () => void }) {
  const { course } = row;
  const view = libraryCourseView(row);
  const progress = resolvedProgress(row);
  return <article className="library-course-card">
    <div className="library-card-cover" data-subject={subjectTheme(course.subject)}><SubjectVisual theme={subjectTheme(course.subject)} large /><div className="library-cover-decoration" aria-hidden="true"><span /><span /><span /></div><span className="library-course-status" data-status={view}>{view}</span></div>
    <div className="library-card-body">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-sm font-medium text-text-secondary wrap-break-word">{course.subject}</p><h3 className="mt-1 text-xl font-bold tracking-tight wrap-break-word"><Link className="hover:underline" to={courseLink(course.id)}>{course.title}</Link></h3></div><CourseActionMenu row={row} busy={busy} onEdit={onEdit} onStatus={onStatus} /></div>
      <p className="library-course-goal text-sm text-text-secondary wrap-break-word" title={course.learning_objective}>{course.learning_objective}</p>
      <div className="library-card-progress"><CourseProgress progress={progress} /></div>
      <TopicPreview row={row} mastery={mastery} />
      {!row.roadmap && <p className="text-xs text-text-secondary">Roadmap preview unavailable</p>}
      <div className="library-card-actions"><Link className={`${primary} grow`} to={continueLink(row)}>{view === 'Active' ? 'Continue learning' : 'View roadmap'}<ArrowRight size={17} aria-hidden="true" /></Link>{view === 'Active' && <Link className={secondary} to={courseLink(course.id)}>View roadmap</Link>}{view === 'Archived' && <button type="button" className={secondary} disabled={busy} onClick={onStatus}>Resume course</button>}</div>
    </div>
  </article>;
}

export function CreateCourseCard() {
  return <Link to="/learning/new" className="library-create-card"><span className="library-create-icon"><Plus size={33} aria-hidden="true" /></span><span className="text-xl font-bold">Create a new course</span><span className="max-w-xs text-sm text-text-secondary">Choose a subject, define a learning goal and create your own roadmap.</span><span className="library-text-link">New course <ArrowRight size={17} aria-hidden="true" /></span></Link>;
}

export function ExploreSubjects({ suggestions }: { suggestions: SubjectSuggestion[] }) {
  return <section aria-labelledby="explore-subjects-heading" className="space-y-4"><div><h2 id="explore-subjects-heading" className="text-2xl font-bold tracking-tight">Explore your next subject</h2><p className="mt-1 text-sm text-text-secondary">Choose a suggested subject to open your course setup.</p></div><div className="library-explore-grid">
    {suggestions.map(suggestion => <Link key={suggestion.subject} to={newCourseLink(suggestion.subject)} className="library-explore-card" data-subject={suggestion.theme}>
      <SubjectVisual theme={suggestion.theme} /><div className="min-w-0"><h3 className="font-semibold wrap-break-word">{suggestion.subject}</h3><p className="mt-1 text-sm text-text-secondary">{suggestion.description}</p>{suggestion.personalized && <span className="library-personalized">From your profile</span>}</div><ArrowRight className="library-explore-arrow" size={17} aria-hidden="true" />
    </Link>)}
  </div></section>;
}

export function LibraryEmpty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="library-empty"><Layers size={32} className="text-copper" aria-hidden="true" /><h3 className="text-xl font-bold">{title}</h3>{children}</div>;
}
