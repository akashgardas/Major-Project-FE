import { useCallback, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ActiveChallenge, AssessmentAnalytics, CourseOverview, DailyQuizPerformance, DashboardPending, LearningStatistics, RecentActivity, RevisionPriorities, WeeklyActivity, dashboardPanel, sectionHeading } from '../components/dashboard/DashboardSections';
import { DashboardQuickActions, DashboardWelcome, TodayLearning } from '../components/dashboard/DashboardActions';
import { DashboardCourses } from '../components/dashboard/DashboardCourses';
import { loadDashboardCourses } from '../components/dashboard/dashboardCoursesData';
import { learningActions, welcomeAction } from '../components/dashboard/dashboardData';
import { useDashboardResource } from '../components/dashboard/useDashboardResource';
import { useStudent } from '../contexts/authContext';
import { dashboardApi } from '../services/dashboardApi';
import { plannerApi } from '../services/api';
import { isResumable, recentWorkflowIds } from '../services/plannerLinks';
import '../components/dashboard/dashboard.css';

export function Dashboard() {
  const student = useStudent();
  const { key } = useLocation();
  return <StudentDashboard key={JSON.stringify([student.id, key])} name={student.name} studentId={student.id} />;
}

function StudentDashboard({ name, studentId }: { name: string; studentId: string }) {
  const summary = useDashboardResource(dashboardApi.summary);
  const performance = useDashboardResource(dashboardApi.performance);
  const activity = useDashboardResource(dashboardApi.activity);
  const courses = useDashboardResource(loadDashboardCourses);
  const [workflowIds] = useState(() => recentWorkflowIds(studentId));
  const loadPlans = useCallback(async (signal: AbortSignal) => {
    const results = await Promise.allSettled(workflowIds.map(id => plannerApi.get(id, signal)));
    signal.throwIfAborted();
    return { workflows: results.flatMap(item => item.status === 'fulfilled' && isResumable(item.value.status) ? [item.value] : []), unavailable: results.some(item => item.status === 'rejected') };
  }, [workflowIds]);
  const plans = useDashboardResource(loadPlans);
  const stats = summary.resource.status === 'ready' ? summary.resource.data : null;
  const scores = performance.resource.status === 'ready' ? performance.resource.data : null;
  const courseData = courses.resource.status === 'ready' ? courses.resource.data : null;
  const accountEvents = activity.resource.status === 'ready' ? activity.resource.data : null;
  const workflows = plans.resource.status === 'ready' ? plans.resource.data.workflows : [];
  const plansUnavailable = plans.resource.status === 'error' || (plans.resource.status === 'ready' && plans.resource.data.unavailable);
  const learningUnavailable = [summary.resource.status, courses.resource.status, performance.resource.status].includes('error');
  const actions = learningActions(stats, courseData, scores, workflows);
  const challengeWithCourses = (courseData?.previews.length ?? 0) <= 1;
  const challengePanel = <section className={dashboardPanel} aria-labelledby="daily-challenge">
    <div className="dash-section-header"><h2 id="daily-challenge" className={sectionHeading}>Daily challenge</h2></div>
    {stats ? <ActiveChallenge summary={stats} /> : <DashboardPending label="your daily challenge" error={summary.resource.status === 'error'} retry={summary.retry} />}
  </section>;

  return <div className="student-dashboard mx-auto max-w-[1480px] p-4 sm:p-7 lg:p-10">
    <DashboardWelcome name={name} recommendation={welcomeAction(actions, stats, courseData)} />
    <section aria-labelledby="learning-overview"><h2 id="learning-overview" className={`${sectionHeading} mb-3`}>Learning overview</h2>{stats ? <LearningStatistics summary={stats} /> : <div className={dashboardPanel}><DashboardPending label="learning statistics" error={summary.resource.status === 'error'} retry={summary.retry} cards={4} /></div>}{courseData && <CourseOverview learning={courseData.learning} />}</section>
    <div className="dash-main-grid">
      <div className="dash-main-column">
        <TodayLearning actions={actions} pending={summary.resource.status === 'loading' || courses.resource.status === 'loading' || performance.resource.status === 'loading'} plansPending={workflowIds.length > 0 && plans.resource.status === 'loading'} unavailable={learningUnavailable} plansUnavailable={plansUnavailable} retryPlans={plans.retry} />
        {!challengeWithCourses && challengePanel}
      </div>
      <div className="dash-main-column">
        <DashboardCourses data={courseData} error={courses.resource.status === 'error'} retry={courses.retry} />
        {challengeWithCourses && challengePanel}
      </div>
    </div>
    <DashboardQuickActions summary={stats} />
    <div className="dash-analytics-grid">
      <section aria-labelledby="performance" className={dashboardPanel}><div className="dash-section-header"><h2 id="performance" className={sectionHeading}>Performance</h2></div>{scores ? <AssessmentAnalytics performance={scores} summary={stats} /> : <DashboardPending label="assessment performance" error={performance.resource.status === 'error'} retry={performance.retry} />}{stats && <DailyQuizPerformance summary={stats} />}{accountEvents ? <WeeklyActivity items={accountEvents} /> : <DashboardPending label="weekly activity" error={activity.resource.status === 'error'} retry={activity.retry} />}</section>
      <div className="dash-main-column"><section aria-labelledby="revision-priorities" className={dashboardPanel}><h2 id="revision-priorities" className={sectionHeading}>Revision priorities</h2>{scores ? <RevisionPriorities performance={scores} /> : <DashboardPending label="revision priorities" error={performance.resource.status === 'error'} retry={performance.retry} />}</section>
        <section aria-labelledby="recent-activity" className={dashboardPanel}><h2 id="recent-activity" className={sectionHeading}>Recent learning activity</h2>{accountEvents || courseData?.learning.recent_activity.length ? <RecentActivity items={accountEvents ?? []} courseEvents={courseData?.learning.recent_activity} /> : null}{!accountEvents && <DashboardPending label="recent activity" error={activity.resource.status === 'error'} retry={activity.retry} />}{accountEvents && !courseData && <p className="mt-3 text-xs text-text-secondary">{courses.resource.status === 'error' ? 'Recent topic activity is unavailable.' : 'Loading recent topic activity…'}</p>}</section></div>
    </div>
  </div>;
}
