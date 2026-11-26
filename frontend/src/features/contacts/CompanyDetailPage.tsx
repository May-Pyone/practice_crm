import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiGet, apiPatch } from '../../api/client';
import type { Company } from '../../types/crm';

export function CompanyDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { data: company, isLoading, error } = useQuery({ queryKey: ['company', id], queryFn: () => apiGet<Company>(`/companies/${id}`), enabled: Boolean(id) });
  const saveCompany = useMutation({
    mutationFn: (body: unknown) => apiPatch<Company>(`/companies/${id}`, body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['company', id] });
      client.invalidateQueries({ queryKey: ['companies'] });
      client.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  const payloadFromForm = (formElement: HTMLFormElement) => {
    const form = new FormData(formElement);
    return { name: form.get('name'), website: form.get('website') || '', phone: form.get('phone') || null, industry: form.get('industry') || null };
  };
  function scheduleSave(formElement: HTMLFormElement) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveCompany.mutate(payloadFromForm(formElement)), 600);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveCompany.mutate(payloadFromForm(event.currentTarget));
  }
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  if (isLoading) return <p>Loading company…</p>;
  if (error || !company) return <div className="empty-panel"><h1>Company not found</h1><p>{error instanceof Error ? error.message : 'This company may have been deleted.'}</p><Link className="secondary-button" to="/contacts">Back to companies</Link></div>;

  return <>
    <div className="page-heading"><div><Link className="back-link" to="/contacts">← Contacts & companies</Link><p className="eyebrow">Company record</p><h1>{company.name}</h1><p>Maintain company information and view the contacts linked to this customer.</p></div></div>
    {saveCompany.error && <p className="form-error">{saveCompany.error.message}</p>}
    <p className="autosave-status" role="status">{saveCompany.isPending ? 'Saving changes…' : saveCompany.isSuccess ? 'Saved automatically' : 'Changes save automatically'}</p>
    <form className="form-card" key={company.updatedAt} onSubmit={submit} onChange={(event) => scheduleSave(event.currentTarget)}>
      <h2>Company details</h2>
      <div className="form-grid">
        <label>Company name<input name="name" defaultValue={company.name} required /></label>
        <label>Website<input name="website" type="url" defaultValue={company.website ?? ''} placeholder="https://example.com" /></label>
        <label>Industry<input name="industry" defaultValue={company.industry ?? ''} /></label>
        <label>Phone<input name="phone" defaultValue={company.phone ?? ''} /></label>
      </div>
    </form>
    <section className="panel related-records"><div className="detail-form-heading"><h2>Contacts ({company.contacts?.length ?? 0})</h2><Link className="text-button" to="/contacts">View all</Link></div>{company.contacts?.length ? <div className="related-contact-list">{company.contacts.map((contact) => <button key={contact.id} className="related-contact" type="button" onClick={() => navigate(`/contacts/${contact.id}`)}><strong>{contact.firstName} {contact.lastName}</strong><span>{contact.jobTitle ?? contact.email ?? 'Contact'}</span></button>)}</div> : <p>No contacts are linked to this company yet.</p>}</section>
    <section className="panel detail-summary"><h2>Summary</h2><div><span>Contacts</span><strong>{company.contacts?.length ?? 0}</strong></div><div><span>Open leads</span><strong>{company._count?.leads ?? 0}</strong></div><div><span>Opportunities</span><strong>{company._count?.opportunities ?? 0}</strong></div></section>
  </>;
}
