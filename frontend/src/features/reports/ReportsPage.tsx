import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import type { Dashboard } from '../../types/crm';
import { money } from '../../utils/format';

export function ReportsPage() {
  const { data } = useQuery({ queryKey: ['dashboard'], queryFn: () => apiGet<Dashboard>('/reports/dashboard') });
  const totalLeads = Object.values(data?.leadCounts ?? {}).reduce((sum, value) => sum + (value ?? 0), 0);
  const converted = data?.leadCounts.CONVERTED ?? 0;
  return <><div className="page-heading"><div><p className="eyebrow">Performance</p><h1>Reports</h1><p>See the health of the sales funnel and conversion results.</p></div></div><div className="summary-grid"><article className="summary-card"><span>Total leads</span><strong>{totalLeads}</strong></article><article className="summary-card"><span>Converted leads</span><strong>{converted}</strong></article><article className="summary-card"><span>Open pipeline</span><strong>{money(data?.openPipelineValue)}</strong></article><article className="summary-card"><span>Won revenue</span><strong>{money(data?.wonValue)}</strong></article></div><article className="panel"><h2>Open opportunities by stage</h2><div className="report-bars">{data?.stages.map((stage) => <div key={stage.id}><span>{stage.name}</span><div><i style={{ width: `${Math.min(100, stage.count * 20)}%` }} /></div><b>{stage.count}</b></div>)}</div><p className="hint">Lead conversion rate: {totalLeads ? Math.round((converted / totalLeads) * 100) : 0}%</p></article></>;
}
