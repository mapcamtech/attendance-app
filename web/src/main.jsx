import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Reports from './Reports';
import './styles.css';

function Shell() {
  const [reports, setReports] = useState(window.location.pathname === '/reports');
  const [authenticated, setAuthenticated] = useState(Boolean(localStorage.getItem('token')));
  useEffect(() => {
    const sync = () => { setReports(window.location.pathname === '/reports'); setAuthenticated(Boolean(localStorage.getItem('token'))); };
    window.addEventListener('popstate', sync);
    const timer = window.setInterval(sync, 500);
    return () => { window.removeEventListener('popstate', sync); window.clearInterval(timer); };
  }, []);
  function openReports() { window.history.pushState({}, '', '/reports'); setReports(true); }
  function back() { window.history.pushState({}, '', '/'); setReports(false); }
  if (reports) return <Reports onBack={back} />;
  return <><App />{authenticated && <button onClick={openReports} style={{ position: 'fixed', right: 24, bottom: 24, zIndex: 20, borderRadius: 999, boxShadow: '0 10px 24px rgba(23,32,51,.22)' }}>Reports</button>}</>;
}

createRoot(document.getElementById('root')).render(<Shell />);
