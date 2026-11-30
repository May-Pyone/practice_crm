import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, apiGet, apiPost } from '../../api/client';
import { useAuthStore } from '../../stores/useAuthStore';
import type { User } from '../../types/crm';

type LoginResponse = { token: string; user: User };
type SetupStatus = { setupRequired: boolean };

const demoCredentials = import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === 'true'
  && import.meta.env.VITE_DEMO_EMAIL
  && import.meta.env.VITE_DEMO_PASSWORD
  ? { email: import.meta.env.VITE_DEMO_EMAIL, password: import.meta.env.VITE_DEMO_PASSWORD }
  : null;

export function LoginPage() {
  const setSession = useAuthStore((state) => state.setSession);
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiGet<SetupStatus>('/auth/setup-status')
      .then((status) => setSetupRequired(status.setupRequired))
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to check account setup.'));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setSubmitting(true);
    try {
      const path = setupRequired ? '/auth/setup' : '/auth/login';
      const body = setupRequired ? { name, email, password } : { email, password };
      setSession(await apiPost<LoginResponse>(path, body));
    } catch (reason) {
      if (setupRequired && reason instanceof ApiError && reason.status === 403) {
        setSetupRequired(false);
        setPassword('');
      }
      setError(reason instanceof Error ? reason.message : 'Unable to sign in');
    }
    finally { setSubmitting(false); }
  }

  if (setupRequired === null) {
    return <main className="login-page"><section className="login-card"><p className={error ? 'form-error' : undefined}>{error || 'Checking account setup…'}</p>{error && <button type="button" className="primary-button" onClick={() => window.location.reload()}>Try again</button>}</section></main>;
  }

  const isSetup = setupRequired === true;

  return <main className="login-page"><form className="login-card" onSubmit={submit}>
    <p className="eyebrow">Local CRM</p><h1>{isSetup ? 'Create your administrator account' : 'Welcome back'}</h1>
    <p>{isSetup ? 'Set up the first account to start using your CRM.' : 'Sign in to manage your sales pipeline.'}</p>
    {isSetup && <label>Name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" minLength={2} maxLength={100} required /></label>}
    <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isSetup ? 'new-password' : 'current-password'} minLength={isSetup ? 8 : 1} required /></label>
    {error && <p className="form-error">{error}</p>}
    <button className="primary-button" disabled={submitting || setupRequired === null}>{submitting ? (isSetup ? 'Creating account…' : 'Signing in…') : (isSetup ? 'Create administrator account' : 'Sign in')}</button>
    {isSetup && <p className="hint">This setup form is available only until the first account is created.</p>}
    {demoCredentials && <p className="hint">Development test account: {demoCredentials.email} / {demoCredentials.password}</p>}
  </form></main>;
}
