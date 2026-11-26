import { create } from 'zustand';
import type { User } from '../types/crm';

type Session = { token: string; user: User };
type AuthState = {
  session: Session | null;
  setSession: (session: Session) => void;
  setUser: (user: User) => void;
  logout: () => void;
};

function storedSession(): Session | null {
  const token = localStorage.getItem('crm-token');
  const rawUser = localStorage.getItem('crm-user');
  if (!token || !rawUser) return null;
  try { return { token, user: JSON.parse(rawUser) as User }; } catch { return null; }
}

export const useAuthStore = create<AuthState>((set) => ({
  session: storedSession(),
  setSession: (session) => {
    localStorage.setItem('crm-token', session.token);
    localStorage.setItem('crm-user', JSON.stringify(session.user));
    set({ session });
  },
  setUser: (user) => {
    localStorage.setItem('crm-user', JSON.stringify(user));
    set((state) => state.session ? { session: { ...state.session, user } } : state);
  },
  logout: () => {
    localStorage.removeItem('crm-token');
    localStorage.removeItem('crm-user');
    set({ session: null });
  }
}));
