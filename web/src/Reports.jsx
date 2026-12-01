import { useEffect, useMemo, useState } from 'react';

const REPORTS = [
  ['attendance', 'Daily attendance', 'Check-in, check-out, status, late minutes, overtime, and location.'],
  ['employee', 'Employee attendance', 'Employee totals, present days, absences, late minutes, and overtime.'],
  ['late_absent', 'Late and absent', 'Find late arrivals and absences across the selected period.'],
  ['device_sync', 'Device synchronization', 'Review ZKTeco/device batch receipt and accepted, duplicate, and rejected events.'],
];

function label(key) { return key.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function initialDate(offset) { const date = new Date(); date.setDate(date.getDate() + offset); return date.toISOString().slice(0, 10); }

export default function Reports({ onBack }) {
  const [type, setType] = useState('attendance');
  const [from, setFrom] = useState(initialDate(-30));
  const [to, setTo] = useState(initialDate(0));
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selected = useMemo(() => REPORTS.find(([value]) => value === type), [type]);
  async function load(event) {
    event?.preventDefault();
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/reports/${type}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Report could not be loaded');
      setRows(data.rows || []);
    } catch (loadError) { setError(loadError.message); setRows([]); } finally { setLoading(false); }
  }
  async function download(format) {
    setError('');
    try {
      const response = await fetch(`/api/reports/${type}.${format}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || `${format.toUpperCase()} export failed`); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${type}-${from}-to-${to}.${format}`; link.click(); URL.revokeObjectURL(url);
    } catch (downloadError) { setError(downloadError.message); }
  }
  useEffect(() => { load(); }, [type]);
  const columns = rows.length ? Object.keys(rows[0]) : [];
  return <main style={{ minHeight: '100vh', padding: '32px', background: '#f5f7fb', color: '#172033' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, marginBottom: 24 }}>
      <div><button className="secondary" onClick={onBack}>Back to dashboard</button><p className="eyebrow">Ghana Attendance</p><h1>Reports</h1><p className="muted">{selected?.[2]}</p></div>
      <div style={{ display: 'flex', gap: 10 }}><button onClick={() => download('xlsx')}>Export Excel</button><button onClick={() => download('pdf')}>Export PDF</button></div>
    </header>
    <section className="panel" style={{ marginBottom: 20 }}><form onSubmit={load} className="form-grid">
      <label>Report type<select value={type} onChange={(event) => setType(event.target.value)}>{REPORTS.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></label>
      <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
      <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} required /></label>
      <button type="submit" disabled={loading}>{loading ? 'Loading…' : 'Run report'}</button>
    </form></section>
    {error && <p className="error">{error}</p>}
    <section className="panel"><div className="section-header"><div><h2>{selected?.[1]}</h2><p className="muted">{rows.length} record{rows.length === 1 ? '' : 's'} from {from} to {to}</p></div></div>
      {loading ? <p>Loading report…</p> : rows.length === 0 ? <p className="muted">No records found for this period.</p> : <div style={{ overflowX: 'auto' }}><table><thead><tr>{columns.map((column) => <th key={column}>{label(column)}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{columns.map((column) => <td key={column}>{row[column] == null ? '' : String(row[column])}</td>)}</tr>)}</tbody></table></div>}
    </section>
  </main>;
}
