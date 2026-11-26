import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiGet, apiPatch, apiPost } from '../../api/client';
import type { Lead, User } from '../../types/crm';
import { money } from '../../utils/format';

export function LeadDetailPage() {
  const { id = '' } = useParams();
  const client = useQueryClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { data: lead, isLoading, error } = useQuery({ queryKey: ['lead', id], queryFn: () => apiGet<Lead>(`/leads/${id}`), enabled: Boolean(id) });
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => apiGet<User[]>('/users') });
  const saveLead = useMutation({
    mutationFn: (body: unknown) => apiPatch<Lead>(`/leads/${id}`, body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['lead', id] });
      client.invalidateQueries({ queryKey: ['leads'] });
      client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const convertLead = useMutation({
    mutationFn: () => apiPost(`/leads/${id}/convert`, {}),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['lead', id] });
      client.invalidateQueries({ queryKey: ['leads'] });
      client.invalidateQueries({ queryKey: ['opportunities'] });
      client.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const payloadFromForm = (formElement: HTMLFormElement) => {
    const form = new FormData(formElement);
    return {
      title: form.get('title'),
      estimatedValue: form.get('estimatedValue') || null,
      firstName: form.get('firstName') || null,
      lastName: form.get('lastName') || null,
      email: form.get('email') || '',
      phone: form.get('phone') || null,
      source: form.get('source') || null,
      status: form.get('status'),
      ownerId: form.get('ownerId') || null,
    };
  };

  function saveForm(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveLead.mutate(payloadFromForm(formElement));
  }

  function scheduleSave(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveLead.mutate(payloadFromForm(formElement)), 600);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveForm(event.currentTarget);
  }

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  if (isLoading) return <p>Loading lead…</p>;
  if (error || !lead) return <div className="empty-panel"><h1>Lead not found</h1><p>{error instanceof Error ? error.message : 'This lead may have been deleted.'}</p><Link className="secondary-button" to="/leads">Back to leads</Link></div>;

  return <>
    <div className="page-heading">
      <div>
        <Link className="back-link" to="/leads">← All leads</Link>
        <p className="eyebrow">Lead record</p>
        <h1>{lead.title}</h1>
        <p>Update the lead details, ownership, value, and qualification status.</p>
      </div>
      {lead.status !== 'CONVERTED' && <button className="primary-button" disabled={convertLead.isPending} onClick={() => convertLead.mutate()}>{convertLead.isPending ? 'Converting…' : 'Convert to opportunity'}</button>}
    </div>

    {(saveLead.error || convertLead.error) && <p className="form-error">{(saveLead.error ?? convertLead.error)?.message}</p>}
    <p className="autosave-status" role="status">{saveLead.isPending ? 'Saving changes…' : saveLead.isSuccess ? 'Saved automatically' : 'Changes save automatically'}</p>
    {convertLead.isSuccess && <p className="form-success">Lead converted. The deal is now in the Pipeline.</p>}

    <form className="form-card" onSubmit={submit} onChange={(event) => scheduleSave(event.currentTarget)}>
      <div className="detail-form-heading"><h2>Lead details</h2><span className={`badge ${lead.status.toLowerCase()}`}>{lead.status}</span></div>
      <div className="form-grid">
        <label>Lead title<input name="title" defaultValue={lead.title} required /></label>
        <label>Estimated value<input name="estimatedValue" type="number" min="0" defaultValue={lead.estimatedValue ?? ''} placeholder="5000" /></label>
        <label>First name<input name="firstName" defaultValue={lead.firstName ?? ''} /></label>
        <label>Last name<input name="lastName" defaultValue={lead.lastName ?? ''} /></label>
        <label>Email<input name="email" type="email" defaultValue={lead.email ?? ''} /></label>
        <label>Phone<input name="phone" defaultValue={lead.phone ?? ''} /></label>
        <label>Source<input name="source" defaultValue={lead.source ?? ''} placeholder="Referral, website, event…" /></label>
        <label>Status<select name="status" defaultValue={lead.status}><option value="NEW">New</option><option value="QUALIFIED">Qualified</option><option value="DISQUALIFIED">Disqualified</option><option value="CONVERTED">Converted</option></select></label>
        <label>Owner<select name="ownerId" defaultValue={lead.owner?.id ?? ''}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
      </div>
    </form>

    <section className="panel detail-summary"><h2>Summary</h2><div><span>Current value</span><strong>{money(lead.estimatedValue)}</strong></div><div><span>Owner</span><strong>{lead.owner?.name ?? 'Unassigned'}</strong></div><div><span>Company</span><strong>{lead.company?.name ?? '—'}</strong></div></section>
  </>;
}
