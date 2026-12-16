import { Link, useLocation } from 'react-router-dom';
import {
  ActiveChallenge, AssessmentAnalytics, DailyQuizPerformance, DashboardPending, LearningStatistics, RecentActivity,
  dashboardPanel, sectionHeading,
} from '../components/dashboard/DashboardSections';
import { quickActions } from '../components/dashboard/dashboardLinks';
import { DashboardCourses } from '../components/dashboard/DashboardCourses';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { ResumableWorkflows } from '../components/planner/ResumableWorkflows';
import { useStudent } from '../contexts/authContext';
import { dashboardApi } from '../services/dashboardApi';
import type { DashboardSummary } from '../types/dashboard';

const list = new Intl.ListFormat(undefined, { style: 'long', type: 'conjunction' });

function welcomeMessage(summary: DashboardSummary) {
  const activity = [
    [summary.completed_assessments, 'completed assessment'],
    [summary.completed_daily_quizzes, 'completed daily quiz', 'completed daily quizzes'],
    [summary.uploaded_documents, 'study document'],
    [summary.tutor_conversations, 'Tutor conversation'],
  ] as const;
  const recorded = activity.flatMap(([count, singular, plural = `${singular}s`]) =>
    count ? [`${count} ${count === 1 ? singular : plural}`] : [],
  );
  if (recorded.length) return `Your learning activity includes ${list.format(recorded)}.`;
  return summary.active_challenge
    ? 'Start with today’s quiz to record your first result.'
    : 'Start with a topic you want to practise or upload a study document to ask the AI Tutor a question.';
}

export function Dashboard() {
  const student = useStudent();
  const { key } = useLocation();
  return <StudentDashboard key={JSON.stringify([student.id, key])} name={student.name} email={student.email} />;
}

function StudentDashboard({ name, email }: { name: string; email: string }) {
  const summary = useDashboardResource(dashboardApi.summary);
  const performance = useDashboardResource(dashboardApi.performance);
  const activity = useDashboardResource(dashboardApi.activity);
  const stats = summary.resource.status === 'ready' ? summary.resource.data : null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="wrap-break-word font-headline-xl text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
          Welcome, {name}
        </h1>
        <p className="mt-1 break-all text-sm text-text-secondary">{email}</p>
        {stats && (
          <p className="mt-2 text-sm text-text-secondary sm:text-base">
            {welcomeMessage(stats)}
          </p>
        )}
      </header>

      <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {quickActions.map(item => (
          <Link key={item.to} to={item.to}
            className="flex min-w-0 items-center gap-2 rounded-lg border border-border-subtle bg-surface-card p-2.5 text-sm font-semibold transition-colors hover:border-copper/50 hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-copper sm:px-3">
            <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[19px] text-copper">{item.icon}</span>
            <span>{item.title}</span>
          </Link>
        ))}
      </nav>

      <ResumableWorkflows />
      <DashboardCourses />

      <section aria-labelledby="learning-overview" className={dashboardPanel}>
        <h2 id="learning-overview" className={sectionHeading}>Learning overview</h2>
        {stats ? <LearningStatistics summary={stats} />
          : <DashboardPending label="learning statistics" error={summary.resource.status === 'error'} retry={summary.retry} />}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="daily-challenge" className={`${dashboardPanel} border-l-4 border-l-copper`}>
          <h2 id="daily-challenge" className={sectionHeading}>Daily challenge</h2>
          {stats ? <ActiveChallenge summary={stats} />
            : <DashboardPending label="your daily challenge" error={summary.resource.status === 'error'} retry={summary.retry} />}
        </section>
        <section aria-labelledby="recent-activity" className={`${dashboardPanel} xl:col-start-2 xl:row-span-2 xl:row-start-1`}>
          <h2 id="recent-activity" className={sectionHeading}>Recent learning activity</h2>
          {activity.resource.status === 'ready' ? <RecentActivity items={activity.resource.data} />
            : <DashboardPending label="recent activity" error={activity.resource.status === 'error'} retry={activity.retry} />}
        </section>
        <section aria-labelledby="performance" className={dashboardPanel}>
          <h2 id="performance" className={sectionHeading}>Performance</h2>
          {performance.resource.status === 'ready' ? <AssessmentAnalytics performance={performance.resource.data} />
            : <DashboardPending label="assessment performance" error={performance.resource.status === 'error'} retry={performance.retry} />}
          {stats && <DailyQuizPerformance summary={stats} />}
        </section>
      </div>
    </div>
  );
}
