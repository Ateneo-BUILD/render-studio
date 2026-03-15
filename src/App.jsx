import { useEffect } from 'react';
import useStore from './store/index.js';
import ThreePanelLayout from './components/Layout/ThreePanelLayout.jsx';
import LoginPage from './components/Auth/LoginPage.jsx';

export default function App() {
  const theme = useStore(s => s.theme);
  const user = useStore(s => s.user);
  const loadUser = useStore(s => s.loadUser);
  const loadProjects = useStore(s => s.loadProjects);

  // Apply theme attribute to <html> for CSS selectors
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Check auth status on mount
  useEffect(() => {
    loadUser();
  }, [loadUser]);

  // Load projects only after auth is confirmed
  useEffect(() => {
    if (user) loadProjects();
  }, [user, loadProjects]);

  // user === undefined: still checking auth — render nothing (brief flash prevention)
  if (user === undefined) return null;

  // user === null: not authenticated — show login page
  if (user === null) return <LoginPage />;

  // Authenticated — render the main app
  return <ThreePanelLayout />;
}
