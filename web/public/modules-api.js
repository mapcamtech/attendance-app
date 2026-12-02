(() => {
  const tokenKey = 'ghana_attendance_token';
  const mappings = {
    'ghana-attendance-people': 'people',
    'ghana-attendance-shifts': 'shifts',
    'ghana-attendance-hr-payroll': 'hr-payroll',
    'ghana-attendance-sms-settings': 'sms-alerts',
    'ghana-attendance-branding': 'branding',
    'ghana-attendance-admin-profile': 'admin-profile'
  };
  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  let syncing = false;
  const token = () => localStorage.getItem(tokenKey);
  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` });
  const push = (key, value) => { const module = mappings[key]; if (!module || syncing || !token()) return; fetch(`/api/modules/${module}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ data: JSON.parse(value) }) }).catch(() => {}); };
  Storage.prototype.setItem = function(key, value) { originalSetItem.call(this, key, value); if (this === localStorage) push(key, value); };
  Storage.prototype.removeItem = function(key) { originalRemoveItem.call(this, key); const module = mappings[key]; if (module && !syncing && token()) fetch(`/api/modules/${module}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ data: null }) }).catch(() => {}); };
  async function syncModule(key, module) {
    if (!token()) return false;
    try {
      const response = await fetch(`/api/modules/${module}`, { headers: headers() });
      if (!response.ok) return false;
      const payload = await response.json();
      if (payload.data !== null) { syncing = true; originalSetItem.call(localStorage, key, JSON.stringify(payload.data)); syncing = false; return true; }
      const local = localStorage.getItem(key);
      if (local) await fetch(`/api/modules/${module}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ data: JSON.parse(local) }) });
    } catch (_) {}
    return false;
  }
  window.addEventListener('DOMContentLoaded', async () => {
    const loaded = await Promise.all(Object.entries(mappings).map(([key, module]) => syncModule(key, module)));
    if (loaded.some(Boolean)) window.dispatchEvent(new CustomEvent('modules-api-synced'));
  });
})();
