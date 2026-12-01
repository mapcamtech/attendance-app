import { useEffect, useState } from 'react';

const initialSummary = { people: 0, activeDevices: 0, presentToday: 0, lateToday: 0 };

function Login({ onLogin }) {
  const [form, setForm] = useState({ organizationSlug: '', email: '', password: '', mfaCode: '' });
  const [setupToken, setSetupToken] = useState('');
  const [setup, setSetup] = useState(null);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    const payload = { organizationSlug: form.organizationSlug, email: form.email, password: form.password };
    if (form.mfaCode) payload.mfaCode = form.mfaCode.replace(/\\D/g, '');
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) return setError(data.error || 'Login failed');
    if (data.mfaSetupRequired) {
      setSetupToken(data.setupToken);
      const setupResponse = await fetch('/api/auth/mfa/setup', { method: 'POST', headers: { Authorization: `Bearer ${data.setupToken}` } });
      const setupData = await setupResponse.json();
      if (!setupResponse.ok) return setError(setupData.error || 'MFA setup failed');
      setSetupToken(setupData.setupToken);
      setSetup(setupData);
      return;
    }
    if (data.mfaRequired) {
      setMfaRequired(true);
      return;
    }
    localStorage.setItem('token', data.accessToken);
    onLogin(data.user);
  }

  async function enableMfa(event) {
    event.preventDefault();
    setError('');
    const response = await fetch('/api/auth/mfa/enable', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${setupToken}` }, body: JSON.stringify({ code: form.mfaCode.replace(/\\D/g, '') }) });
    const data = await response.json();
    if (!response.ok) return setError(data.error || 'MFA verification failed');
    localStorage.setItem('token', data.accessToken);
    onLogin(data.user);
  }

  return (
    <main className="auth-shell">
      <form className="panel auth-panel" onSubmit={setup ? enableMfa : submit}>
        <p className="eyebrow">Ghana Attendance</p>
        <h1>{setup ? 'Set up verification' : 'Sign in'}</h1>
        {!setup && <label>Organization slug<input value={form.organizationSlug} onChange={(e) => setForm({ ...form, organizationSlug: e.target.value })} required /></label>}
        {!setup && <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>}
        {!setup && <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>}
        {setup && <><p>Scan the QR code with your authenticator app, then enter the six-digit code.</p><img className="qr" src={setup.qrCodeDataUrl} alt="Authenticator setup QR code" /><p className="manual-key">Manual key: {setup.manualKey}</p></>}
        {(mfaRequired || setup) && <label>Authenticator code<input inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={form.mfaCode} onChange={(e) => setForm({ ...form, mfaCode: e.target.value.replace(/\\D/g, '') })} required /></label>}
        {error && <p className="error">{error}</p>}
        <button type="submit">{setup ? 'Enable verification' : mfaRequired ? 'Verify code' : 'Sign in'}</button>
      </form>
    </main>
  );
}

function Dashboard({ user, onLogout }) {
  const [summary, setSummary] = useState(initialSummary);
  const [error, setError] = useState('');
  useEffect(() => { const token = localStorage.getItem('token'); if (!token) return; fetch('/api/dashboard/summary', { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => { if (response.status === 401) { localStorage.removeItem('token'); onLogout(); return null; } if (!response.ok) throw new Error('Dashboard data could not be loaded'); return response.json(); }).then((data) => data && setSummary(data)).catch((err) => setError(err.message)); }, [onLogout]);
  return <main className="dashboard-shell"><header className="topbar"><div><p className="eyebrow">Ghana Attendance</p><h1>Attendance dashboard</h1></div><div className="user-area">{user.firstName} {user.lastName}<button className="secondary" onClick={onLogout}>Sign out</button></div></header>{error && <p className="error">{error}</p>}<section className="stats-grid"><article className="stat"><span>People</span><strong>{summary.people}</strong></article><article className="stat"><span>Active devices</span><strong>{summary.activeDevices}</strong></article><article className="stat"><span>Present today</span><strong>{summary.presentToday}</strong></article><article className="stat"><span>Late today</span><strong>{summary.lateToday}</strong></article></section><section className="panel"><h2>Stage 5 workspace</h2><p>People, shifts, device management, exports, SMS, and WhatsApp workflows will be added here in the next dashboard increments.</p></section></main>;
}

export default function App() {
  const [user, setUser] = useState(null); const [booting, setBooting] = useState(true);
  useEffect(() => { const token = localStorage.getItem('token'); if (!token) { setBooting(false); return; } fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => { if (response.status === 401) { localStorage.removeItem('token'); return null; } return response.ok ? response.json() : null; }).then((currentUser) => setUser(currentUser)).finally(() => setBooting(false)); }, []);
  if (booting) return <main className="auth-shell"><p>Loading…</p></main>;
  if (!user) return <Login onLogin={setUser} />;
  return <Dashboard user={user} onLogout={() => { localStorage.removeItem('token'); setUser(null); }} />;
}
