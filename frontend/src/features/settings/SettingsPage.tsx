import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../../api/client';
import type { PipelineStage, Team, User } from '../../types/crm';

type SettingsSection = 'users' | 'teams' | 'stages';

export function SettingsPage() {
  const client = useQueryClient();
  const [section, setSection] = useState<SettingsSection>('users');
  const [showForm, setShowForm] = useState(false);
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => apiGet<User[]>('/users') });
  const { data: teams = [] } = useQuery({ queryKey: ['teams'], queryFn: () => apiGet<Team[]>('/teams') });
  const { data: stages = [] } = useQuery({ queryKey: ['stages'], queryFn: () => apiGet<PipelineStage[]>('/pipeline-stages') });
  const createUser = useMutation({
    mutationFn: (body: unknown) => apiPost('/users', body),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['users'] }); setShowForm(false); },
  });
  const createTeam = useMutation({
    mutationFn: (body: unknown) => apiPost('/teams', body),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['teams'] }); setShowForm(false); },
  });
  const createStage = useMutation({
    mutationFn: (body: unknown) => apiPost('/pipeline-stages', body),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['stages'] }); setShowForm(false); },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (section === 'users') {
      createUser.mutate({ name: form.get('name'), email: form.get('email'), password: form.get('password'), role: form.get('role'), teamId: form.get('teamId') || undefined });
    }
    if (section === 'teams') {
      createTeam.mutate({ name: form.get('name'), managerId: form.get('managerId') || undefined });
    }
    if (section === 'stages') {
      createStage.mutate({
        name: form.get('name'),
        position: Number(form.get('position')),
        probability: Number(form.get('probability')),
        isWon: form.get('outcome') === 'WON',
        isLost: form.get('outcome') === 'LOST',
      });
    }
  }

  const label = section === 'users' ? 'user' : section === 'teams' ? 'team' : 'stage';
  const isSaving = createUser.isPending || createTeam.isPending || createStage.isPending;
  const changeSection = (nextSection: SettingsSection) => { setSection(nextSection); setShowForm(false); };

  return <>
    <div className="page-heading">
      <div><p className="eyebrow">Administration</p><h1>Settings</h1><p>Manage people, sales teams, and pipeline stages.</p></div>
      <button className="primary-button" disabled={isSaving} onClick={() => setShowForm((value) => !value)}>+ New {label}</button>
    </div>

    <div className="tabs">
      <button disabled={isSaving} className={section === 'users' ? 'active' : ''} onClick={() => changeSection('users')}>Users</button>
      <button disabled={isSaving} className={section === 'teams' ? 'active' : ''} onClick={() => changeSection('teams')}>Teams</button>
      <button disabled={isSaving} className={section === 'stages' ? 'active' : ''} onClick={() => changeSection('stages')}>Pipeline stages</button>
    </div>

    {showForm && <form className="form-card" onSubmit={submit}>
      {section === 'users' ? <>
        <h2>New user</h2>
        <div className="form-grid">
          <label>Name<input name="name" required /></label>
          <label>Email<input type="email" name="email" required /></label>
          <label>Password<input type="password" name="password" minLength={6} required /></label>
          <label>Role<select name="role"><option value="SALES_REP">Sales rep</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option></select></label>
          <label>Team<select name="teamId"><option value="">No team</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        </div>
      </> : section === 'teams' ? <>
        <h2>New team</h2>
        <div className="form-grid"><label>Team name<input name="name" required /></label><label>Manager<select name="managerId"><option value="">No manager</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label></div>
      </> : <>
        <h2>New pipeline stage</h2>
        <div className="form-grid">
          <label>Stage name<input name="name" required /></label>
          <label>Position<input type="number" name="position" defaultValue={stages.length} min="0" required /></label>
          <label>Probability<input type="number" name="probability" defaultValue="0" min="0" max="100" required /></label>
          <fieldset className="stage-outcome-fieldset"><legend>Stage outcome</legend><label className="checkbox-label"><input type="radio" name="outcome" value="OPEN" defaultChecked />Open / other</label><label className="checkbox-label"><input type="radio" name="outcome" value="WON" />Won</label><label className="checkbox-label"><input type="radio" name="outcome" value="LOST" />Lost</label></fieldset>
        </div>
      </>}
      <div className="form-actions"><button className="primary-button" disabled={isSaving}>{isSaving ? `Saving ${label}…` : `Save ${label}`}</button><button type="button" className="secondary-button" disabled={isSaving} onClick={() => setShowForm(false)}>Cancel</button></div>
    </form>}

    <div className="table-panel"><table><thead>{section === 'users' ? <tr><th>Name</th><th>Email</th><th>Role</th><th>Team</th></tr> : section === 'teams' ? <tr><th>Team</th><th>Manager</th><th>Members</th></tr> : <tr><th>Stage</th><th>Position</th><th>Probability</th><th>Type</th></tr>}</thead><tbody>{section === 'users' ? users.map((user) => <tr key={user.id}><td><strong>{user.name}</strong></td><td>{user.email}</td><td><span className="badge">{user.role.replace('_', ' ')}</span></td><td>{user.team?.name ?? '—'}</td></tr>) : section === 'teams' ? teams.map((team) => <tr key={team.id}><td><strong>{team.name}</strong></td><td>{team.manager?.name ?? '—'}</td><td>{team.members?.length ?? 0}</td></tr>) : stages.map((stage) => <tr key={stage.id}><td><strong>{stage.name}</strong></td><td>{stage.position}</td><td>{stage.probability}%</td><td>{stage.isWon ? 'Won' : stage.isLost ? 'Lost' : 'Open'}</td></tr>)}</tbody></table></div>
  </>;
}
