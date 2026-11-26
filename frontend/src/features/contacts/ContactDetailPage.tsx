import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiGet, apiPatch } from '../../api/client';
import type { Company, Contact } from '../../types/crm';

export function ContactDetailPage() {
  const { id = '' } = useParams();
  const client = useQueryClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { data: contact, isLoading, error } = useQuery({ queryKey: ['contact', id], queryFn: () => apiGet<Contact>(`/contacts/${id}`), enabled: Boolean(id) });
  const { data: companies = [] } = useQuery({ queryKey: ['companies'], queryFn: () => apiGet<Company[]>('/companies') });
  const saveContact = useMutation({
    mutationFn: (body: unknown) => apiPatch<Contact>(`/contacts/${id}`, body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['contact', id] });
      client.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  const payloadFromForm = (formElement: HTMLFormElement) => {
    const form = new FormData(formElement);
    return {
      firstName: form.get('firstName'),
      lastName: form.get('lastName'),
      email: form.get('email') || '',
      phone: form.get('phone') || null,
      jobTitle: form.get('jobTitle') || null,
      companyId: form.get('companyId') || null,
    };
  };

  function scheduleSave(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveContact.mutate(payloadFromForm(formElement)), 600);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveContact.mutate(payloadFromForm(event.currentTarget));
  }

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  if (isLoading) return <p>Loading contact…</p>;
  if (error || !contact) return <div className="empty-panel"><h1>Contact not found</h1><p>{error instanceof Error ? error.message : 'This contact may have been deleted.'}</p><Link className="secondary-button" to="/contacts">Back to contacts</Link></div>;

  return <>
    <div className="page-heading"><div><Link className="back-link" to="/contacts">← Contacts</Link><p className="eyebrow">Contact record</p><h1>{contact.firstName} {contact.lastName}</h1><p>Keep this customer’s contact information and company relationship up to date.</p></div></div>
    {saveContact.error && <p className="form-error">{saveContact.error.message}</p>}
    <p className="autosave-status" role="status">{saveContact.isPending ? 'Saving changes…' : saveContact.isSuccess ? 'Saved automatically' : 'Changes save automatically'}</p>
    <form className="form-card" key={contact.updatedAt} onSubmit={submit} onChange={(event) => scheduleSave(event.currentTarget)}>
      <h2>Contact details</h2>
      <div className="form-grid">
        <label>First name<input name="firstName" defaultValue={contact.firstName} required /></label>
        <label>Last name<input name="lastName" defaultValue={contact.lastName} required /></label>
        <label>Email<input name="email" type="email" defaultValue={contact.email ?? ''} /></label>
        <label>Phone<input name="phone" defaultValue={contact.phone ?? ''} /></label>
        <label>Job title<input name="jobTitle" defaultValue={contact.jobTitle ?? ''} /></label>
        <label>Company<select name="companyId" defaultValue={contact.companyId ?? ''}><option value="">No company</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
      </div>
    </form>
    <section className="panel detail-summary"><h2>Summary</h2><div><span>Company</span><strong>{contact.company?.name ?? 'No company'}</strong></div><div><span>Email</span><strong>{contact.email ?? '—'}</strong></div><div><span>Phone</span><strong>{contact.phone ?? '—'}</strong></div></section>
  </>;
}
