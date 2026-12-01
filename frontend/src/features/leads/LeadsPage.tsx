import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiGet, apiPost } from '../../api/client';
import type { Lead, User } from '../../types/crm';
import { money } from '../../utils/format';

export function LeadsPage() {
  const client = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const { data: leads = [], isLoading } = useQuery({ queryKey: ['leads'], queryFn: () => apiGet<Lead[]>('/leads') });
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => apiGet<User[]>('/users') });
  const createLead = useMutation({ mutationFn: (body: unknown) => apiPost<Lead>('/leads', body), onSuccess: () => { client.invalidateQueries({ queryKey: ['leads'] }); client.invalidateQueries({ queryKey: ['dashboard'] }); setShowForm(false); } });
  const convertLead = useMutation({ mutationFn: (id: string) => apiPost(`/leads/${id}/convert`, {}), onSuccess: () => { client.invalidateQueries({ queryKey: ['leads'] }); client.invalidateQueries({ queryKey: ['opportunities'] }); client.invalidateQueries({ queryKey: ['dashboard'] }); } });

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); createLead.mutate({ title: form.get('title'), firstName: form.get('firstName') || undefined, lastName: form.get('lastName') || undefined, email: form.get('email') || undefined, phone: form.get('phone') || undefined, source: form.get('source') || undefined, estimatedValue: form.get('estimatedValue') || undefined, ownerId: form.get('ownerId') || undefined }); }

  return <><div className="page-heading"><div><p className="eyebrow">Sales intake</p><h1>Leads</h1><p>Capture and qualify potential customers before they become opportunities.</p></div><button className="primary-button" disabled={createLead.isPending} onClick={() => setShowForm((value) => !value)}>+ New lead</button></div>
    {showForm && <form className="form-card" onSubmit={submit}><h2>New lead</h2><div className="form-grid"><label>Lead title<input name="title" placeholder="Website redesign project" required /></label><label>Estimated value<input name="estimatedValue" type="number" min="0" placeholder="5000" /></label><label>First name<input name="firstName" /></label><label>Last name<input name="lastName" /></label><label>Email<input name="email" type="email" /></label><label>Phone<input name="phone" /></label><label>Source<input name="source" placeholder="Referral, website, event…" /></label><label>Owner<select name="ownerId"><option value="">Me</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label></div><div className="form-actions"><button className="primary-button" disabled={createLead.isPending}>{createLead.isPending ? 'Saving lead…' : 'Save lead'}</button><button type="button" className="secondary-button" disabled={createLead.isPending} onClick={() => setShowForm(false)}>Cancel</button></div></form>}
    {createLead.error && <p className="form-error">{createLead.error.message}</p>}
    <div className="table-panel"><table><thead><tr><th>Lead</th><th>Contact</th><th>Owner</th><th>Value</th><th>Status</th><th /></tr></thead><tbody>{isLoading ? <tr><td colSpan={6}>Loading leads…</td></tr> : leads.length ? leads.map((lead) => <tr key={lead.id}><td><Link className="record-link" to={`/leads/${lead.id}`}><strong>{lead.title}</strong><span>{lead.source ?? 'No source'}</span></Link></td><td>{lead.firstName || lead.lastName ? `${lead.firstName ?? ''} ${lead.lastName ?? ''}` : '—'}<span>{lead.email ?? '—'}</span></td><td>{lead.owner?.name ?? 'Unassigned'}</td><td>{money(lead.estimatedValue)}</td><td><span className={`badge ${lead.status.toLowerCase()}`}>{lead.status}</span></td><td><div className="table-actions"><Link className="text-button" to={`/leads/${lead.id}`}>Open</Link>{lead.status !== 'CONVERTED' && <button className="text-button" disabled={convertLead.isPending} onClick={() => convertLead.mutate(lead.id)}>Convert</button>}</div></td></tr>) : <tr><td colSpan={6}>No leads yet. Create your first one.</td></tr>}</tbody></table></div>
  </>;
}
