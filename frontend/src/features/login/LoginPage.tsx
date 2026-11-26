import { useState } from 'react';
import type { FormEvent } from 'react';
import { apiPost } from '../../api/client';
import { useAuthStore } from '../../stores/useAuthStore';
import type { User } from '../../types/crm';

type LoginResponse = { token: string; user: User };

export function LoginPage() {
  const setSession = useAuthStore((state) => state.setSession);
  const [email, setEmail] = useState('admin@local.crm');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setSubmitting(true);
    try { setSession(await apiPost<LoginResponse>('/auth/login', { email, password })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to sign in'); }
    finally { setSubmitting(false); }
  }

  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <p className="eyebrow">Local CRM</p><h1>Welcome back</h1><p>Sign in to manage your sales pipeline.</p>
    <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error && <p className="form-error">{error}</p>}
    <button className="primary-button" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
    <p className="hint">Initial local account: admin@local.crm / admin123</p>
  </form></main>;
}
