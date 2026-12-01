import { useEffect, useState } from 'react';

const initialSummary = { people: 0, activeDevices: 0, presentToday: 0, lateToday: 0 };

function Login({ onLogin }) {
  const [form, setForm] = useState({ organizationSlug: '', email: '', password: '' });
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || 'Login failed');
      return;
    }
    localStorage.setItem('token', data.accessToken);
    onLogin(data.user);
  }

  return (
    <main className="auth-shell">
      <form className="panel auth-panel" onSubmit={submit}>
        <p className="eyebrow">Ghana Attendance</p>
        <h1>Sign in</h1>
        <label>Organization slug<input value={form.organizationSlug} onChange={(e) => setForm({ ...form, organizationSlug: e.target.value })} required /></label>
        <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
        <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}

function Dashboard({ user, onLogout }) {
  const [summary, setSummary] = useState(initialSummary);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/dashboard/summary', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.status === 401) {
          localStorage.removeItem('token');
          onLogout();
          return null;
        }
        if (!response.ok) throw new Error('Dashboard data could not be loaded');
        return response.json();
      })
      .then((data) => data && setSummary(data))
      .catch((err) => setError(err.message));
  }, [onLogout]);

  return (
    <main className="dashboard-shell">
      <header className="topbar"><div><p className="eyebrow">Ghana Attendance</p><h1>Attendance dashboard</h1></div><div className="user-area">{user.firstName} {user.lastName}<button className="secondary" onClick={onLogout}>Sign out</button></div></header>
      {error && <p className="error">{error}</p>}
      <section className="stats-grid">
        <article className="stat"><span>People</span><strong>{summary.people}</strong></article>
        <article className="stat"><span>Active devices</span><strong>{summary.activeDevices}</strong></article>
        <article className="stat"><span>Present today</span><strong>{summary.presentToday}</strong></article>
        <article className="stat"><span>Late today</span><strong>{summary.lateToday}</strong></article>
      </section>
      <section className="panel"><h2>Stage 5 workspace</h2><p>People, shifts, device management, exports, SMS, and WhatsApp workflows will be added here in the next dashboard increments.</p></section>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setBooting(false);
      return;
    }
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.status === 401) {
          localStorage.removeItem('token');
          return null;
        }
        return response.ok ? response.json() : null;
      })
      .then((currentUser) => setUser(currentUser))
      .finally(() => setBooting(false));
  }, []);

  if (booting) return <main className="auth-shell"><p>Loading…</p></main>;
  if (!user) return <Login onLogin={setUser} />;
  return <Dashboard user={user} onLogout={() => { localStorage.removeItem('token'); setUser(null); }} />;
}
