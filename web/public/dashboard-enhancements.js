(() => {
  const tokenKey = 'ghana_attendance_token';
  const brandingKey = 'ghana-attendance-branding';
  const chartId = 'admin-overview-chart';
  const readArray = keys => { for (const key of keys) { try { const value = JSON.parse(localStorage.getItem(key) || 'null'); if (Array.isArray(value)) return value; } catch (_) {} } return []; };
  const numberFor = (obj, names) => { const wanted = new Set(names.map(x => x.toLowerCase().replace(/[^a-z0-9]/g, ''))); let found = null; const walk = value => { if (found !== null || value === null || value === undefined) return; if (Array.isArray(value)) { value.forEach(walk); return; } if (typeof value !== 'object') return; Object.entries(value).forEach(([key, val]) => { if (found !== null) return; if (wanted.has(key.toLowerCase().replace(/[^a-z0-9]/g, ''))) { if (typeof val === 'number') found = val; else if (Array.isArray(val)) found = val.length; } if (found === null) walk(val); }); }; walk(obj); return found; };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
  async function getData() {
    const people = readArray(['ghana-attendance-people']);
    const devices = readArray(['ghana-attendance-devices', 'ghana-attendance-biometric-devices']);
    let dashboard = {}, reports = {};
    const token = localStorage.getItem(tokenKey);
    if (token) {
      const headers = { Authorization: `Bearer ${token}` };
      try { const response = await fetch('/api/dashboard', { headers }); if (response.ok) dashboard = await response.json(); } catch (_) {}
      try { const response = await fetch('/api/reports', { headers }); if (response.ok) reports = await response.json(); } catch (_) {}
    }
    return {
      people: people.length,
      devices: devices.filter(device => String(device.status || 'active').toLowerCase() !== 'inactive').length,
      present: numberFor(dashboard, ['presentToday', 'present_today', 'todayPresent', 'checkedInToday', 'clockedInToday']) ?? numberFor(reports, ['presentToday', 'present_today', 'todayPresent']) ?? 0,
      late: numberFor(dashboard, ['lateToday', 'late_today', 'todayLate', 'lateCountToday']) ?? numberFor(reports, ['lateToday', 'late_today', 'todayLate']) ?? 0
    };
  }
  function removeStageFive() {
    document.querySelectorAll('h1,h2,h3,h4,p,span,button').forEach(element => {
      if (!/stage\s*5\s*(workspace)?/i.test(element.textContent || '')) return;
      const box = element.closest('section,article,[data-stage],.card') || element.parentElement;
      if (box && box.id !== chartId && box.id !== 'root') box.remove();
    });
  }
  async function render() {
    const root = document.getElementById('root');
    if (!root || root.querySelector('input[type="password"]')) return;
    removeStageFive();
    let card = document.getElementById(chartId);
    if (!card) { card = document.createElement('section'); card.id = chartId; root.prepend(card); }
    const brand = (() => { try { return (JSON.parse(localStorage.getItem(brandingKey) || '{}').brandName || 'Dashboard').trim(); } catch (_) { return 'Dashboard'; } })();
    const data = await getData();
    const max = Math.max(data.people, data.devices, data.present, data.late, 1);
    const bar = value => Math.max(4, Math.round((value / max) * 95));
    card.innerHTML = `<div class="overview-head"><div><p class="overview-kicker">Live overview</p><h2 class="overview-title">${escapeHtml(brand)} overview</h2></div><button class="overview-refresh" type="button">Refresh</button></div><div class="overview-metrics"><div class="overview-metric"><strong>${data.people}</strong><span>Enrolled people</span></div><div class="overview-metric"><strong>${data.devices}</strong><span>Active devices</span></div><div class="overview-metric"><strong>${data.present}</strong><span>Present today</span></div><div class="overview-metric"><strong>${data.late}</strong><span>Late today</span></div></div><svg class="overview-graph" viewBox="0 0 800 150" role="img" aria-label="Dashboard attendance overview chart"><line x1="25" y1="125" x2="775" y2="125" stroke="#94a3b8" stroke-width="1"/><rect x="75" y="${125 - bar(data.people)}" width="105" height="${bar(data.people)}" rx="12" fill="#2563eb"/><rect x="255" y="${125 - bar(data.devices)}" width="105" height="${bar(data.devices)}" rx="12" fill="#16a34a"/><rect x="435" y="${125 - bar(data.present)}" width="105" height="${bar(data.present)}" rx="12" fill="#7c3aed"/><rect x="615" y="${125 - bar(data.late)}" width="105" height="${bar(data.late)}" rx="12" fill="#ea580c"/><text x="127" y="145" text-anchor="middle" fill="currentColor" font-size="12">People</text><text x="307" y="145" text-anchor="middle" fill="currentColor" font-size="12">Devices</text><text x="487" y="145" text-anchor="middle" fill="currentColor" font-size="12">Present</text><text x="667" y="145" text-anchor="middle" fill="currentColor" font-size="12">Late</text></svg>`;
    card.querySelector('.overview-refresh').onclick = render;
  }
  let scheduled = false;
  const schedule = () => { if (scheduled) return; scheduled = true; setTimeout(() => { scheduled = false; render(); }, 150); };
  document.addEventListener('DOMContentLoaded', schedule);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(schedule, 700);
})();
