import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiGet, apiPatch, apiPost } from '../../api/client';
import { PipelineStageTabs } from '../../components/PipelineStageTabs';
import { OutcomeToast } from '../../components/OutcomeToast';
import type { Activity, Opportunity, OpportunityLog, PipelineStage, User } from '../../types/crm';
import { date, dateInput, money } from '../../utils/format';

const dateForInput = (value?: string | null) => value ? new Date(value).toISOString().slice(0, 10) : '';
const activityTypes: Array<{ type: Activity['type']; label: string; icon: string }> = [
  { type: 'TASK', label: 'To Do', icon: '✓' },
  { type: 'CALL', label: 'Call', icon: '☎' },
  { type: 'EMAIL', label: 'Email', icon: '✉' },
  { type: 'MEETING', label: 'Meeting', icon: '▣' },
  { type: 'DOCUMENT', label: 'Documents', icon: '▤' },
];
const activityType = (type: Activity['type']) => activityTypes.find((item) => item.type === type) ?? activityTypes[0];
const logTimestamp = (value: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

export function OpportunityDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const outcomeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [outcomeTransition, setOutcomeTransition] = useState<'WON' | 'LOST' | null>(null);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [activityTypeValue, setActivityTypeValue] = useState<Activity['type']>('TASK');
  const [showLog, setShowLog] = useState(false);
  const { data: opportunity, isLoading, error } = useQuery({ queryKey: ['opportunity', id], queryFn: () => apiGet<Opportunity>(`/opportunities/${id}`), enabled: Boolean(id) });
  const { data: stages = [] } = useQuery({ queryKey: ['stages'], queryFn: () => apiGet<PipelineStage[]>('/pipeline-stages') });
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => apiGet<User[]>('/users') });
  const { data: logs = [], isLoading: logsLoading, error: logsError } = useQuery({ queryKey: ['opportunity-logs', id], queryFn: () => apiGet<OpportunityLog[]>(`/opportunities/${id}/logs`), enabled: Boolean(id) && showLog });
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['opportunity', id] });
    client.invalidateQueries({ queryKey: ['opportunities'] });
    client.invalidateQueries({ queryKey: ['dashboard'] });
    client.invalidateQueries({ queryKey: ['opportunity-logs', id] });
  };
  const saveOpportunity = useMutation({ mutationFn: (body: unknown) => apiPatch<Opportunity>(`/opportunities/${id}`, body), onSuccess: refresh });
  const createActivity = useMutation({
    mutationFn: (body: unknown) => apiPost<Activity>('/activities', body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['opportunity', id] });
      client.invalidateQueries({ queryKey: ['activities'] });
      client.invalidateQueries({ queryKey: ['dashboard'] });
      client.invalidateQueries({ queryKey: ['opportunity-logs', id] });
      setShowActivityForm(false);
    },
  });
  const completeActivity = useMutation({
    mutationFn: (activityId: string) => apiPatch<Activity>(`/activities/${activityId}`, { status: 'DONE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['opportunity', id] });
      client.invalidateQueries({ queryKey: ['activities'] });
      client.invalidateQueries({ queryKey: ['dashboard'] });
      client.invalidateQueries({ queryKey: ['opportunity-logs', id] });
    },
  });

  const payloadFromForm = (formElement: HTMLFormElement) => {
    const form = new FormData(formElement);
    return {
      title: form.get('title'),
      amount: form.get('amount') || null,
      probability: form.get('probability'),
      closeDate: form.get('closeDate') || null,
      ownerId: form.get('ownerId') || null,
      lossReason: form.get('lossReason') || null,
      contactName: form.get('contactName') || null,
      contactEmail: form.get('contactEmail') || '',
      contactPhone: form.get('contactPhone') || null,
    };
  };

  function saveForm(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveOpportunity.mutate(payloadFromForm(formElement));
  }

  function scheduleSave(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveOpportunity.mutate(payloadFromForm(formElement)), 600);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveForm(event.currentTarget);
  }

  function submitActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activityTypeValue === 'MEETING') { scheduleMeeting(); return; }
    const form = new FormData(event.currentTarget);
    createActivity.mutate({
      type: activityTypeValue,
      subject: form.get('subject'),
      dueAt: new Date(`${form.get('dueAt')}T09:00:00`).toISOString(),
      description: form.get('description') || undefined,
      opportunityId: id,
    });
  }

  function showOutcomeTransition(outcome: 'WON' | 'LOST') {
    if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
    setOutcomeTransition(outcome);
    outcomeTimer.current = setTimeout(() => setOutcomeTransition(null), 2600);
  }

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); if (outcomeTimer.current) clearTimeout(outcomeTimer.current); }, []);
  useEffect(() => {
    if (!showActivityForm && !showLog) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setShowActivityForm(false); setShowLog(false); } };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showActivityForm, showLog]);

  function openActivityForm() { setActivityTypeValue('TASK'); setShowActivityForm(true); }
  function scheduleMeeting() {
    setShowActivityForm(false);
    navigate({ pathname: '/calendar', search: new URLSearchParams({ opportunityId: id, opportunityName: opportunity?.title ?? '' }).toString() });
  }

  function changeStage(stage: PipelineStage) {
    if (!opportunity || stage.id === opportunity.stageId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveOpportunity.mutate({ stageId: stage.id }, {
      onSuccess: () => {
        if (stage.isWon) showOutcomeTransition('WON');
        if (stage.isLost) showOutcomeTransition('LOST');
      },
    });
  }

  if (isLoading) return <p>Loading opportunity…</p>;
  if (error || !opportunity) return <div className="empty-panel"><h1>Opportunity not found</h1><p>{error instanceof Error ? error.message : 'This deal may have been deleted.'}</p><Link className="secondary-button" to="/opportunities">Back to pipeline</Link></div>;

  return <>
    <div className="page-heading">
      <div>
        <Link className="back-link" to="/opportunities">← Pipeline</Link>
        <p className="eyebrow">Opportunity record</p>
        <h1>{opportunity.title}</h1>
        <p>Edit deal information, expected revenue, ownership, and sales stage.</p>
      </div>
      <div className="header-actions"><button className="secondary-button" onClick={() => setShowLog(true)}>Log</button><button className="primary-button" onClick={openActivityForm}>+ Add activity</button></div>
    </div>

    {saveOpportunity.error && <p className="form-error">{saveOpportunity.error.message}</p>}
    <p className="autosave-status" role="status">{saveOpportunity.isPending ? 'Saving changes…' : saveOpportunity.isSuccess ? 'Saved automatically' : 'Changes save automatically'}</p>
    {outcomeTransition && <OutcomeToast outcome={outcomeTransition} />}
    <PipelineStageTabs stages={stages} activeStageId={opportunity.stageId} onSelect={changeStage} label="Change pipeline stage" />

    <form className="form-card" key={opportunity.updatedAt} onSubmit={submit} onChange={(event) => scheduleSave(event.currentTarget)}>
      <div className="detail-form-heading"><h2>Opportunity details</h2><span className={`badge ${opportunity.status.toLowerCase()}`}>{opportunity.status}</span></div>
      <div className="form-grid">
        <label>Deal name<input name="title" defaultValue={opportunity.title} required /></label>
        <label>Expected revenue<input name="amount" type="number" min="0" defaultValue={opportunity.amount ?? ''} /></label>
        <label>Probability (%)<input name="probability" type="number" min="0" max="100" defaultValue={opportunity.probability} /></label>
        <label>Expected close date<input name="closeDate" type="date" defaultValue={dateForInput(opportunity.closeDate)} /></label>
        <label>Owner<select name="ownerId" defaultValue={opportunity.owner?.id ?? ''}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
        <label>Loss reason<input name="lossReason" defaultValue={opportunity.lossReason ?? ''} /></label>
        <label>Contact name<input name="contactName" defaultValue={opportunity.contactName ?? ''} /></label>
        <label>Contact email<input name="contactEmail" type="email" defaultValue={opportunity.contactEmail ?? ''} /></label>
        <label>Contact phone<input name="contactPhone" defaultValue={opportunity.contactPhone ?? ''} /></label>
      </div>
    </form>

    <section className="panel related-records activity-records"><div className="detail-form-heading"><h2>Activities ({opportunity.activities?.length ?? 0})</h2><button className="text-button" onClick={openActivityForm}>+ Add activity</button></div>{opportunity.activities?.length ? <ul className="activity-list">{opportunity.activities.map((activity) => <li key={activity.id}><div className="activity-name"><span className="activity-inline-icon" aria-hidden="true">{activityType(activity.type).icon}</span><div><strong>{activity.subject}</strong><span>{activityType(activity.type).label} · due {date(activity.dueAt)}</span></div></div><div className="activity-item-actions"><span className={`badge ${activity.status.toLowerCase()}`}>{activity.status}</span>{activity.status === 'PLANNED' && <button className="text-button" disabled={completeActivity.isPending} onClick={() => completeActivity.mutate(activity.id)}>Mark done</button>}</div></li>)}</ul> : <p>No activities yet. Add a to do, call, email, meeting, or document for this deal.</p>}</section>

    <section className="panel detail-summary"><h2>Summary</h2><div><span>Current value</span><strong>{money(opportunity.amount)}</strong></div><div><span>Owner</span><strong>{opportunity.owner?.name ?? 'Unassigned'}</strong></div><div><span>Company</span><strong>{opportunity.company?.name ?? '—'}</strong></div></section>
    {showActivityForm && <div className="modal-backdrop" onMouseDown={() => setShowActivityForm(false)}>
      <form className="form-card compact-form modal-card" role="dialog" aria-modal="true" aria-labelledby="new-activity-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submitActivity}>
        <div className="modal-heading"><h2 id="new-activity-title">Add activity</h2><button className="modal-close" type="button" onClick={() => setShowActivityForm(false)} aria-label="Close activity form">×</button></div>
        <p className="modal-context">Related to: <strong>{opportunity.title}</strong></p>
        <div className="activity-type-tabs" role="tablist" aria-label="Activity type">{activityTypes.map((item) => <button key={item.type} type="button" role="tab" aria-selected={activityTypeValue === item.type} className={`activity-type-tab${activityTypeValue === item.type ? ' active' : ''}`} onClick={() => setActivityTypeValue(item.type)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}</div>
        {activityTypeValue === 'MEETING' ? <div className="meeting-schedule-prompt"><span aria-hidden="true">▦</span><strong>Schedule a meeting in your calendar</strong></div> : <div className="form-grid"><label>Subject<input name="subject" autoFocus required placeholder={`Add ${activityType(activityTypeValue).label.toLowerCase()} details`} /></label><label>Due date<input name="dueAt" type="date" defaultValue={dateInput()} required /></label><label className="form-full-width">Description<textarea name="description" rows={3} placeholder="Optional notes" /></label></div>}
        {createActivity.error && <p className="form-error">{createActivity.error.message}</p>}
        <div className="form-actions">{activityTypeValue === 'MEETING' ? <button type="button" className="primary-button" onClick={scheduleMeeting}>Schedule</button> : <button className="primary-button" disabled={createActivity.isPending}>{createActivity.isPending ? 'Adding…' : 'Add activity'}</button>}<button type="button" className="secondary-button" onClick={() => setShowActivityForm(false)}>Cancel</button></div>
      </form>
    </div>}
    {showLog && <div className="modal-backdrop" onMouseDown={() => setShowLog(false)}>
      <section className="form-card compact-form modal-card log-modal" role="dialog" aria-modal="true" aria-labelledby="opportunity-log-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading"><div><h2 id="opportunity-log-title">Activity log</h2><p className="modal-context">Changes and actions for <strong>{opportunity.title}</strong></p></div><button className="modal-close" type="button" onClick={() => setShowLog(false)} aria-label="Close activity log">×</button></div>
        {logsLoading ? <p>Loading activity log…</p> : logsError ? <p className="form-error">{logsError.message}</p> : logs.length ? <ol className="opportunity-log-list">{logs.map((log) => <li key={log.id}><div className="log-avatar">{(log.actor?.name ?? 'S').slice(0, 1).toUpperCase()}</div><div className="log-content"><div className="log-meta"><strong>{log.actor?.name ?? 'System'}</strong><time>{logTimestamp(log.createdAt)}</time></div><p>{log.message}</p>{log.metadata?.changes?.filter((entry) => entry.from !== entry.to).map((entry, index) => <div className="log-change" key={`${log.id}-${index}`}><span>{entry.from}</span><b>→</b><strong>{entry.to}</strong><small>({entry.field})</small></div>)}</div></li>)}</ol> : <p>No log entries yet.</p>}
      </section>
    </div>}
  </>;
}
