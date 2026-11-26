import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import type { Dashboard } from '../../types/crm';
import { date, money } from '../../utils/format';

export function DashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: () => apiGet<Dashboard>('/reports/dashboard') });
  const summary = [
    ['Open pipeline', money(data?.openPipelineValue)],
    ['Open opportunities', String(data?.openOpportunities ?? 0)],
    ['Overdue activities', String(data?.overdueActivities ?? 0)],
    ['Won revenue', money(data?.wonValue)]
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Dashboard</h1>
          <p>Track pipeline health and follow-up work.</p>
        </div>
      </div>
      <div className="summary-grid">
        {summary.map(([label, value]) => (
          <article className="summary-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <div className="two-column">
        <article className="panel"><h2>Pipeline by stage</h2>{isLoading ? <p>Loading…</p> : <div className="stage-summary">{data?.stages.map((stage) => <div key={stage.id}><span>{stage.name}</span><strong>{stage.count}</strong><small>{stage.probability}% likely</small></div>)}</div>}</article>
        <article className="panel"><h2>Next activities</h2>{data?.upcomingActivities.length ? <ul className="activity-list">{data.upcomingActivities.map((activity) => <li key={activity.id}><div><strong>{activity.subject}</strong><span>{activity.opportunity?.title ?? activity.lead?.title ?? 'General activity'}</span></div><time>{date(activity.dueAt)}</time></li>)}</ul> : <p>No activities planned. Add one from the Activities page.</p>}</article>
      </div>
    </>
  );
}
