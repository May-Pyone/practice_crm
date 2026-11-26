import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../../api/client';
import { useAuthStore } from '../../stores/useAuthStore';
import type { Role, Team, User } from '../../types/crm';

const roleLabels: Record<Role, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  SALES_REP: 'Sales rep',
};

export function StaffPage() {
  const session = useAuthStore((state) => state.session);
  const isAdmin = session?.user.role === 'ADMIN';
  const client = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);
  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiGet<User[]>('/users'),
    enabled: isAdmin,
  });
  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: () => apiGet<Team[]>('/teams'),
    enabled: isAdmin,
  });
  const createStaff = useMutation({
    mutationFn: (body: unknown) => apiPost<User>('/users', body),
    onSuccess: (staffMember) => {
      client.invalidateQueries({ queryKey: ['users'] });
      formRef.current?.reset();
      setCreatedEmail(staffMember.email);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCreatedEmail(null);
    createStaff.mutate({
      name: form.get('name'),
      email: form.get('email'),
      password: form.get('password'),
      role: form.get('role'),
      teamId: form.get('teamId') || undefined,
    });
  }

  if (!isAdmin) {
    return <div className="empty-panel"><p className="eyebrow">Restricted</p><h1>Staff</h1><p>Only an administrator can create and manage staff accounts.</p></div>;
  }

  return <>
    <div className="page-heading">
      <div>
        <p className="eyebrow">Administration</p>
        <h1>Staff</h1>
        <p>Create staff login accounts and view your team directory.</p>
      </div>
    </div>

    <form ref={formRef} className="form-card compact-form" onSubmit={submit}>
      <h2>Add staff member</h2>
      <p className="hint">The staff member can sign in immediately with the email and password entered here.</p>
      <div className="form-grid">
        <label>Full name<input name="name" autoComplete="name" required /></label>
        <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="new-password" minLength={6} required /></label>
        <label>Role<select name="role" defaultValue="SALES_REP"><option value="SALES_REP">Sales rep</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option></select></label>
        <label>Team (optional)<select name="teamId"><option value="">No team</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
      </div>
      <p className="hint">Sales reps handle sales work. Managers can manage teams and pipeline stages. Admins can create staff accounts.</p>
      {createStaff.error && <p className="form-error">{createStaff.error.message}</p>}
      {createdEmail && <p className="form-success">Account created for {createdEmail}. They can log in now.</p>}
      <div className="form-actions"><button className="primary-button" disabled={createStaff.isPending}>{createStaff.isPending ? 'Creating…' : 'Create staff account'}</button></div>
    </form>

    <div className="page-heading">
      <div><h2>Staff directory</h2><p>{staff.length} account{staff.length === 1 ? '' : 's'} in this CRM.</p></div>
    </div>
    <div className="table-panel"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Team</th><th>Login</th></tr></thead><tbody>
      {isLoading ? <tr><td colSpan={5}>Loading staff…</td></tr> : staff.length ? staff.map((member) => <tr key={member.id}><td><strong>{member.name}</strong></td><td>{member.email}</td><td><span className="badge">{roleLabels[member.role]}</span></td><td>{member.team?.name ?? '—'}</td><td>Ready</td></tr>) : <tr><td colSpan={5}>No staff accounts yet.</td></tr>}
    </tbody></table></div>
  </>;
}
