import { useEffect } from 'react';
import useStore from './store/index.js';
import ThreePanelLayout from './components/Layout/ThreePanelLayout.jsx';
import LoginPage from './components/Auth/LoginPage.jsx';
import ShareView from './components/Share/ShareView.jsx';

export default function App() {
  const theme = useStore(s => s.theme);
  const user = useStore(s => s.user);
  const loadUser = useStore(s => s.loadUser);
  const loadProjects = useStore(s => s.loadProjects);

  // Apply theme attribute to <html> for CSS selectors
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Public share route — no auth required
  const shareMatch = window.location.pathname.match(/^\/s\/([a-zA-Z0-9]+)$/);
  if (shareMatch) return <ShareView shareId={shareMatch[1]} />;

  // Check auth status on mount
  useEffect(() => { loadUser(); }, [loadUser]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load projects only after auth is confirmed
  useEffect(() => { if (user) loadProjects(); }, [user, loadProjects]); // eslint-disable-line react-hooks/exhaustive-deps

  if (user === undefined) return null;
  if (user === null) return <LoginPage />;
  return <ThreePanelLayout />;
}
