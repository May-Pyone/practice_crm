import { AppRoutes } from './routes/AppRoutes';
import { LoginPage } from './features/login/LoginPage';
import { useAuthStore } from './stores/useAuthStore';

export default function App() {
  const session = useAuthStore((state) => state.session);
  return session ? <AppRoutes /> : <LoginPage />;
}
