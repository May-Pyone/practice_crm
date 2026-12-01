import { useEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../api/client';
import { OutcomeToast } from '../../components/OutcomeToast';
import { useAuthStore } from '../../stores/useAuthStore';
import type { Activity, Contact, Opportunity, PipelineStage } from '../../types/crm';
import { dateInput, money } from '../../utils/format';

type ActivityFilter = 'overdue' | 'today' | 'planned' | 'none';
type ActivitySummary = Record<ActivityFilter, number>;

const activityFilterOptions: Array<{ key: ActivityFilter; label: string }> = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'planned', label: 'Planned' },
  { key: 'none', label: 'Others' },
];
const activityTypes: Array<{ type: Activity['type']; label: string; icon: string }> = [
  { type: 'TASK', label: 'To Do', icon: '✓' },
  { type: 'CALL', label: 'Call', icon: '☎' },
  { type: 'EMAIL', label: 'Email', icon: '✉' },
  { type: 'MEETING', label: 'Meeting', icon: '▣' },
  { type: 'DOCUMENT', label: 'Documents', icon: '▤' },
];

function activityState(opportunity: Opportunity): ActivityFilter {
  const nextActivity = opportunity.activities
    ?.filter((activity) => activity.status === 'PLANNED')
    .sort((first, second) => new Date(first.dueAt).getTime() - new Date(second.dueAt).getTime())[0];

  if (!nextActivity) return 'none';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDate = new Date(nextActivity.dueAt);
  dueDate.setHours(0, 0, 0, 0);
  if (dueDate < today) return 'overdue';
  if (dueDate.getTime() === today.getTime()) return 'today';
  return 'planned';
}

export function OpportunitiesPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const session = useAuthStore((state) => state.session);
  const draggedOpportunityId = useRef<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropStageId, setDropStageId] = useState<string | null>(null);
  const [activityFilters, setActivityFilters] = useState<Record<string, ActivityFilter | null>>({});
  const [activityOpportunity, setActivityOpportunity] = useState<Opportunity | null>(null);
  const [activityTypeValue, setActivityTypeValue] = useState<Activity['type']>('TASK');
  const [outcomeTransition, setOutcomeTransition] = useState<'WON' | 'LOST' | null>(null);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);
  const [opportunityPendingDeletion, setOpportunityPendingDeletion] = useState<Opportunity | null>(null);
  const [stageMenuId, setStageMenuId] = useState<string | null>(null);
  const [stageBeingEdited, setStageBeingEdited] = useState<PipelineStage | null>(null);
  const [stagePendingDeletion, setStagePendingDeletion] = useState<PipelineStage | null>(null);
  const outcomeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: stages = [] } = useQuery({
    queryKey: ['stages'],
    queryFn: () => apiGet<PipelineStage[]>('/pipeline-stages'),
  });
  const { data: opportunities = [] } = useQuery({
    queryKey: ['opportunities'],
    queryFn: () => apiGet<Opportunity[]>('/opportunities'),
  });
  const { data: contacts = [] } = useQuery({ queryKey: ['contacts'], queryFn: () => apiGet<Contact[]>('/contacts') });

  const refresh = () => {
    client.invalidateQueries({ queryKey: ['opportunities'] });
    client.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const create = useMutation({
    mutationFn: (body: unknown) => apiPost<Opportunity>('/opportunities', body),
    onSuccess: () => { refresh(); resetContactFields(); setShowForm(false); },
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) => apiPatch(`/opportunities/${id}`, body),
    onSuccess: refresh,
  });
  const removeOpportunity = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/opportunities/${id}`),
    onSuccess: () => { setActionMenuId(null); setOpportunityPendingDeletion(null); refresh(); },
  });
  const updateStage = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) => apiPatch<PipelineStage>(`/pipeline-stages/${id}`, body),
    onSuccess: () => {
      setStageBeingEdited(null);
      setStageMenuId(null);
      client.invalidateQueries({ queryKey: ['stages'] });
      refresh();
    },
  });
  const removeStage = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/pipeline-stages/${id}`),
    onSuccess: () => {
      setStagePendingDeletion(null);
      setStageMenuId(null);
      client.invalidateQueries({ queryKey: ['stages'] });
      refresh();
    },
  });
  const outcome = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'WON' | 'LOST' }) => apiPost(`/opportunities/${id}/outcome`, { status }),
    onSuccess: (_data, variables) => { refresh(); showOutcomeTransition(variables.status); },
  });
  const createActivity = useMutation({
    mutationFn: (body: unknown) => apiPost<Activity>('/activities', body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['opportunities'] });
      client.invalidateQueries({ queryKey: ['activities'] });
      client.invalidateQueries({ queryKey: ['dashboard'] });
      setActivityOpportunity(null);
    },
  });

  function showOutcomeTransition(status: 'WON' | 'LOST') {
    if (outcomeTimer.current) clearTimeout(outcomeTimer.current);
    setOutcomeTransition(status);
    outcomeTimer.current = setTimeout(() => setOutcomeTransition(null), 2600);
  }

  useEffect(() => () => { if (outcomeTimer.current) clearTimeout(outcomeTimer.current); }, []);
  useEffect(() => {
    if (!showForm && !activityOpportunity) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setShowForm(false); setActivityOpportunity(null); } };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showForm, activityOpportunity]);
  useEffect(() => {
    if (!actionMenuId && !stageMenuId) return;
    const closeActionMenus = () => { setActionMenuId(null); setStageMenuId(null); };
    window.addEventListener('click', closeActionMenus);
    return () => window.removeEventListener('click', closeActionMenus);
  }, [actionMenuId, stageMenuId]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    create.mutate({ title: form.get('title'), amount: form.get('amount') || undefined, stageId: form.get('stageId'), contactId: selectedContactId || undefined, contactName: contactName || undefined, contactEmail: contactEmail || undefined, contactPhone: contactPhone || undefined });
  }

  function resetContactFields() { setSelectedContactId(''); setContactName(''); setContactEmail(''); setContactPhone(''); }
  function openNewOpportunity() { resetContactFields(); setShowForm(true); }
  function closeNewOpportunity() { resetContactFields(); setShowForm(false); }
  function selectContact(contactId: string) {
    setSelectedContactId(contactId);
    const contact = contacts.find((item) => item.id === contactId);
    setContactName(contact ? `${contact.firstName} ${contact.lastName}` : '');
    setContactEmail(contact?.email ?? '');
    setContactPhone(contact?.phone ?? '');
  }
  function openActivityForm(opportunity: Opportunity) { setActivityTypeValue('TASK'); setActivityOpportunity(opportunity); }
  function submitActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activityOpportunity) return;
    if (activityTypeValue === 'MEETING') { scheduleMeeting(); return; }
    const form = new FormData(event.currentTarget);
    createActivity.mutate({
      type: activityTypeValue,
      subject: form.get('subject'),
      dueAt: new Date(`${form.get('dueAt')}T09:00:00`).toISOString(),
      description: form.get('description') || undefined,
      opportunityId: activityOpportunity.id,
    });
  }
  function scheduleMeeting() {
    if (!activityOpportunity) return;
    const search = new URLSearchParams({ opportunityId: activityOpportunity.id, opportunityName: activityOpportunity.title }).toString();
    setActivityOpportunity(null);
    navigate({ pathname: '/calendar', search });
  }

  function startDrag(event: DragEvent<HTMLElement>, id: string) {
    // DataTransfer is required by Firefox and avoids relying on an async state update.
    draggedOpportunityId.current = id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-crm-opportunity', id);
    event.dataTransfer.setData('text/plain', id);
    setDraggedId(id);
  }

  function dropOnStage(event: DragEvent<HTMLElement>, stageId: string) {
    event.preventDefault();
    const id = event.dataTransfer.getData('application/x-crm-opportunity')
      || event.dataTransfer.getData('text/plain')
      || draggedOpportunityId.current;
    const opportunity = opportunities.find((item) => item.id === id);

    if (opportunity && opportunity.stageId !== stageId) {
      const targetStage = stages.find((stage) => stage.id === stageId);
      update.mutate({ id: opportunity.id, body: { stageId } }, {
        onSuccess: () => {
          if (targetStage?.isWon) showOutcomeTransition('WON');
          if (targetStage?.isLost) showOutcomeTransition('LOST');
        },
      });
    }
    draggedOpportunityId.current = null;
    setDraggedId(null);
    setDropStageId(null);
  }

  function endDrag() {
    draggedOpportunityId.current = null;
    setDraggedId(null);
    setDropStageId(null);
  }

  const opportunitiesInStage = (stageId: string) => opportunities.filter((item) => item.stageId === stageId);
  const estimatedRevenueForStage = (stageId: string) => opportunitiesInStage(stageId).reduce((total, item) => total + Number(item.amount ?? 0), 0);
  const filteredOpportunitiesInStage = (stageId: string) => {
    const filter = activityFilters[stageId];
    const stageOpportunities = opportunitiesInStage(stageId);
    return filter ? stageOpportunities.filter((item) => activityState(item) === filter) : stageOpportunities;
  };
  const activitySummaryForStage = (stageId: string): ActivitySummary => opportunitiesInStage(stageId).reduce<ActivitySummary>((summary, opportunity) => {
    summary[activityState(opportunity)] += 1;
    return summary;
  }, { overdue: 0, today: 0, planned: 0, none: 0 });
  const toggleActivityFilter = (stageId: string, filter: ActivityFilter) => {
    setActivityFilters((current) => ({ ...current, [stageId]: current[stageId] === filter ? null : filter }));
  };
  function changeCardStage(opportunity: Opportunity, stageId: string) {
    const targetStage = stages.find((stage) => stage.id === stageId);
    update.mutate({ id: opportunity.id, body: { stageId } }, {
      onSuccess: () => {
        if (targetStage?.isWon) showOutcomeTransition('WON');
        if (targetStage?.isLost) showOutcomeTransition('LOST');
      },
    });
  }
  function requestDelete(opportunity: Opportunity) { setActionMenuId(null); setOpportunityPendingDeletion(opportunity); }
  function closeDeleteDialog() { if (!removeOpportunity.isPending) setOpportunityPendingDeletion(null); }
  function confirmDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (opportunityPendingDeletion) removeOpportunity.mutate(opportunityPendingDeletion.id);
  }
  function editStage(stage: PipelineStage) { setStageMenuId(null); setStageBeingEdited(stage); }
  function requestStageDelete(stage: PipelineStage) { setStageMenuId(null); setStagePendingDeletion(stage); }
  function closeStageDeleteDialog() { if (!removeStage.isPending) setStagePendingDeletion(null); }
  function confirmStageDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stagePendingDeletion) removeStage.mutate(stagePendingDeletion.id);
  }
  function submitStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stageBeingEdited) return;
    const form = new FormData(event.currentTarget);
    updateStage.mutate({
      id: stageBeingEdited.id,
      body: {
        name: form.get('name'),
        position: Number(form.get('position')),
        probability: Number(form.get('probability')),
        isWon: form.get('outcome') === 'WON',
        isLost: form.get('outcome') === 'LOST',
      },
    });
  }
  const canManageStages = session?.user.role === 'ADMIN' || session?.user.role === 'MANAGER';

  return <>
    <div className="page-heading">
      <div>
        <p className="eyebrow">Sales pipeline</p>
        <h1>Pipeline</h1>
        <p>Drag a deal into a stage, or manage a column from its settings icon.</p>
      </div>
      <button className="primary-button" disabled={create.isPending} onClick={openNewOpportunity}>+ New opportunity</button>
    </div>
    {removeOpportunity.error && <p className="form-error">{removeOpportunity.error.message}</p>}

    {showForm && <div className="modal-backdrop" onMouseDown={() => !create.isPending && closeNewOpportunity()}>
      <form className="form-card compact-form modal-card" role="dialog" aria-modal="true" aria-labelledby="new-opportunity-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submit}>
        <div className="modal-heading"><h2 id="new-opportunity-title">New opportunity</h2><button className="modal-close" type="button" disabled={create.isPending} onClick={closeNewOpportunity} aria-label="Close new opportunity form">×</button></div>
        <div className="form-grid">
          <label>Deal name<input name="title" autoFocus required /></label>
          <label>Expected revenue<input name="amount" type="number" min="0" /></label>
          <label>Stage<select name="stageId" required>{stages.filter((stage) => !stage.isWon && !stage.isLost).map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></label>
          <label>Existing contact<select value={selectedContactId} onChange={(event) => selectContact(event.target.value)}><option value="">No saved contact selected</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.firstName} {contact.lastName}{contact.company ? ` · ${contact.company.name}` : ''}</option>)}</select></label>
          <label>Contact name<input name="contactName" value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Enter a name or select a saved contact" /></label>
          <label>Contact email<input name="contactEmail" type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} placeholder="name@example.com" /></label>
          <label>Contact phone<input name="contactPhone" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="Phone number" /></label>
        </div>
        <div className="form-actions"><button className="primary-button" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create opportunity'}</button><button type="button" className="secondary-button" disabled={create.isPending} onClick={closeNewOpportunity}>Cancel</button></div>
      </form>
    </div>}

    {activityOpportunity && <div className="modal-backdrop" onMouseDown={() => setActivityOpportunity(null)}>
      <form className="form-card compact-form modal-card" role="dialog" aria-modal="true" aria-labelledby="pipeline-activity-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submitActivity}>
        <div className="modal-heading"><h2 id="pipeline-activity-title">Add activity</h2><button className="modal-close" type="button" onClick={() => setActivityOpportunity(null)} aria-label="Close activity form">×</button></div>
        <p className="modal-context">Related to: <strong>{activityOpportunity.title}</strong></p>
        <div className="activity-type-tabs" role="tablist" aria-label="Activity type">{activityTypes.map((item) => <button key={item.type} type="button" role="tab" aria-selected={activityTypeValue === item.type} className={`activity-type-tab${activityTypeValue === item.type ? ' active' : ''}`} onClick={() => setActivityTypeValue(item.type)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}</div>
        {activityTypeValue === 'MEETING' ? <div className="meeting-schedule-prompt"><span aria-hidden="true">▦</span><strong>Schedule a meeting in your calendar</strong></div> : <div className="form-grid"><label>Subject<input name="subject" autoFocus required placeholder={`Add ${activityTypes.find((item) => item.type === activityTypeValue)?.label.toLowerCase() ?? 'activity'} details`} /></label><label>Due date<input name="dueAt" type="date" defaultValue={dateInput()} required /></label><label className="form-full-width">Description<textarea name="description" rows={3} placeholder="Optional notes" /></label></div>}
        {createActivity.error && <p className="form-error">{createActivity.error.message}</p>}
        <div className="form-actions">{activityTypeValue === 'MEETING' ? <button type="button" className="primary-button" onClick={scheduleMeeting}>Schedule</button> : <button className="primary-button" disabled={createActivity.isPending}>{createActivity.isPending ? 'Adding…' : 'Add activity'}</button>}<button type="button" className="secondary-button" onClick={() => setActivityOpportunity(null)}>Cancel</button></div>
      </form>
    </div>}

    {opportunityPendingDeletion && <div className="modal-backdrop" onMouseDown={closeDeleteDialog}>
      <form className="form-card compact-form modal-card delete-confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-opportunity-title" aria-describedby="delete-opportunity-description" onMouseDown={(event) => event.stopPropagation()} onSubmit={confirmDelete}>
        <div className="delete-confirmation-icon" aria-hidden="true">!</div>
        <h2 id="delete-opportunity-title">Delete opportunity?</h2>
        <p id="delete-opportunity-description">You are about to permanently delete <strong>{opportunityPendingDeletion.title}</strong>. This action cannot be undone.</p>
        {removeOpportunity.error && <p className="form-error">{removeOpportunity.error.message}</p>}
        <div className="form-actions"><button type="button" className="secondary-button" disabled={removeOpportunity.isPending} onClick={closeDeleteDialog}>Cancel</button><button className="danger-button" disabled={removeOpportunity.isPending}>{removeOpportunity.isPending ? 'Deleting…' : 'Delete opportunity'}</button></div>
      </form>
    </div>}

    {stageBeingEdited && <div className="modal-backdrop" onMouseDown={() => !updateStage.isPending && setStageBeingEdited(null)}>
      <form className="form-card compact-form modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-stage-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submitStage}>
        <div className="modal-heading"><h2 id="edit-stage-title">Edit pipeline stage</h2><button className="modal-close" type="button" disabled={updateStage.isPending} onClick={() => setStageBeingEdited(null)} aria-label="Close stage editor">×</button></div>
        <div className="form-grid">
          <label>Stage name<input name="name" defaultValue={stageBeingEdited.name} autoFocus required /></label>
          <label>Position<input name="position" type="number" min="0" defaultValue={stageBeingEdited.position} required /></label>
          <label>Probability<input name="probability" type="number" min="0" max="100" defaultValue={stageBeingEdited.probability} required /></label>
          <fieldset className="stage-outcome-fieldset"><legend>Stage outcome</legend><label className="checkbox-label"><input name="outcome" type="radio" value="OPEN" defaultChecked={!stageBeingEdited.isWon && !stageBeingEdited.isLost} />Open / other</label><label className="checkbox-label"><input name="outcome" type="radio" value="WON" defaultChecked={stageBeingEdited.isWon} />Won</label><label className="checkbox-label"><input name="outcome" type="radio" value="LOST" defaultChecked={stageBeingEdited.isLost} />Lost</label></fieldset>
        </div>
        <p className="hint">Won and lost stages automatically set the outcome when a deal is moved into that column.</p>
        {updateStage.error && <p className="form-error">{updateStage.error.message}</p>}
        <div className="form-actions"><button className="primary-button" disabled={updateStage.isPending}>{updateStage.isPending ? 'Saving…' : 'Save stage'}</button><button type="button" className="secondary-button" disabled={updateStage.isPending} onClick={() => setStageBeingEdited(null)}>Cancel</button></div>
      </form>
    </div>}

    {stagePendingDeletion && <div className="modal-backdrop" onMouseDown={closeStageDeleteDialog}>
      <form className="form-card compact-form modal-card delete-confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-stage-title" aria-describedby="delete-stage-description" onMouseDown={(event) => event.stopPropagation()} onSubmit={confirmStageDelete}>
        <div className="delete-confirmation-icon" aria-hidden="true">!</div>
        <h2 id="delete-stage-title">Delete pipeline stage?</h2>
        <p id="delete-stage-description">Delete <strong>{stagePendingDeletion.name}</strong>? Stages that still contain opportunities must be emptied first.</p>
        {removeStage.error && <p className="form-error">{removeStage.error.message}</p>}
        <div className="form-actions"><button type="button" className="secondary-button" disabled={removeStage.isPending} onClick={closeStageDeleteDialog}>Cancel</button><button className="danger-button" disabled={removeStage.isPending}>{removeStage.isPending ? 'Deleting…' : 'Delete stage'}</button></div>
      </form>
    </div>}

    {outcomeTransition && <OutcomeToast outcome={outcomeTransition} />}

    <div className="kanban-board">
      {stages.map((stage) => {
        const stageOpportunities = opportunitiesInStage(stage.id);
        const filteredOpportunities = filteredOpportunitiesInStage(stage.id);
        const activitySummary = activitySummaryForStage(stage.id);
        const totalOpportunities = stageOpportunities.length;
        return <section
          className={`kanban-column${dropStageId === stage.id ? ' drop-target' : ''}`}
          key={stage.id}
          onDragEnter={(event) => { event.preventDefault(); setDropStageId(stage.id); }}
          onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}
          onDragLeave={(event) => { if (event.currentTarget === event.target) setDropStageId(null); }}
          onDrop={(event) => dropOnStage(event, stage.id)}
        >
          <header className="kanban-column-header">
            <div className="stage-heading"><strong>{stage.name}</strong>{canManageStages && <div className="stage-menu" onClick={(event) => event.stopPropagation()}><button className="stage-menu-trigger" type="button" aria-label={`Settings for ${stage.name} stage`} title="Stage settings" aria-haspopup="menu" aria-expanded={stageMenuId === stage.id} onClick={() => setStageMenuId((current) => current === stage.id ? null : stage.id)}>⚙</button>{stageMenuId === stage.id && <div className="stage-action-menu" role="menu" aria-label={`Settings for ${stage.name} stage`}><button type="button" role="menuitem" onClick={() => editStage(stage)}>Edit stage</button><button type="button" role="menuitem" className="danger-menu-item" onClick={() => requestStageDelete(stage)}>Delete stage</button></div>}</div>}</div>
            <div className="stage-activity-row">
              <div className="activity-progress" role="group" aria-label={`Filter ${stage.name} by next activity`}>
                {totalOpportunities === 0 ? <div className="activity-progress-empty" title="No opportunities in this stage" /> : activityFilterOptions.map((filter) => {
                  const count = activitySummary[filter.key];
                  if (count === 0) return null;
                  const isActive = activityFilters[stage.id] === filter.key;
                  const accessibleLabel = `${filter.label}: ${count} ${count === 1 ? 'opportunity' : 'opportunities'}. Click to ${isActive ? 'show all cards' : 'filter this column'}.`;
                  return <button
                    key={filter.key}
                    type="button"
                    className={`activity-progress-segment ${filter.key}${isActive ? ' active' : ''}`}
                    style={{ flexGrow: count, flexBasis: 0 }}
                    onClick={() => toggleActivityFilter(stage.id, filter.key)}
                    aria-pressed={isActive}
                    aria-label={accessibleLabel}
                    data-tooltip={filter.label}
                  />;
                })}
              </div>
              <span className="stage-total" title={`Expected revenue: ${money(estimatedRevenueForStage(stage.id))}`}>{money(estimatedRevenueForStage(stage.id))}</span>
            </div>
          </header>
          <div className="kanban-cards">
          {filteredOpportunities.map((item) => <article
            className={`opportunity-card clickable-card${draggedId === item.id ? ' dragging' : ''}`}
            key={item.id}
            draggable
            onDragStart={(event) => startDrag(event, item.id)}
            onDragEnd={endDrag}
            onClick={() => navigate(`/opportunities/${item.id}`)}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate(`/opportunities/${item.id}`); } }}
            role="link"
            tabIndex={0}
          >
            <div className="card-title-row">
              <h3>{item.title}</h3>
              <div className="card-menu" onClick={(event) => event.stopPropagation()} onDragStart={(event) => event.stopPropagation()}>
                <button className="card-menu-trigger" type="button" aria-label={`Actions for ${item.title}`} aria-haspopup="menu" aria-expanded={actionMenuId === item.id} onClick={() => setActionMenuId((current) => current === item.id ? null : item.id)}>⋮</button>
                {actionMenuId === item.id && <div className="card-action-menu" role="menu" aria-label={`Actions for ${item.title}`}>
                  <button type="button" role="menuitem" onClick={() => navigate(`/opportunities/${item.id}`)}>Edit</button>
                  <button type="button" role="menuitem" className="danger-menu-item" disabled={removeOpportunity.isPending} onClick={() => requestDelete(item)}>Delete</button>
                </div>}
              </div>
            </div>
            <strong>{money(item.amount)}</strong>
            <p>{item.owner?.name ?? 'Unassigned'}</p>
            <select value={item.stageId} onClick={(event) => event.stopPropagation()} onDragStart={(event) => event.stopPropagation()} onChange={(event) => changeCardStage(item, event.target.value)}>{stages.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
            {item.status === 'OPEN' && <div className="card-actions"><button onDragStart={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); outcome.mutate({ id: item.id, status: 'WON' }); }}>Won</button><button onDragStart={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); outcome.mutate({ id: item.id, status: 'LOST' }); }}>Lost</button><button className="card-activity-button" onDragStart={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); openActivityForm(item); }} aria-label={`Add activity for ${item.title}`} title="Add activity">◷</button></div>}
          </article>)}
            {activityFilters[stage.id] && filteredOpportunities.length === 0 && <p className="activity-filter-empty">No {activityFilterOptions.find((filter) => filter.key === activityFilters[stage.id])?.label.toLowerCase()} cards in this stage.</p>}
          </div>
        </section>;
      })}
    </div>
  </>;
}
