(() => {
  const sidebarId = 'admin-dashboard-sidebar';
  const mobileToggleId = 'admin-dashboard-mobile-toggle';
  const backdropId = 'admin-dashboard-sidebar-backdrop';
  const links = [
    ['◈', 'Dashboard', '/'],
    ['▦', 'Admin control panel', '/control-panel.html'],
    ['◉', 'Employees & students', '/people.html'],
    ['⌁', 'Biometric devices', '/devices.html'],
    ['◷', 'Shift system', '/shifts.html'],
    ['▣', 'HR & payroll', '/hr-payroll.html'],
    ['✉', 'SMS alerts', '/sms-alerts.html'],
    ['▤', 'Reports', '/reports.html'],
    ['◎', 'Admin profile', '/admin-profile.html']
  ];
  const close = () => { document.getElementById(sidebarId)?.classList.remove('open'); document.getElementById(backdropId)?.remove(); };
  const makeLink = ([icon, label, href]) => { const link = document.createElement('a'); link.href = href; link.innerHTML = `<span aria-hidden="true">${icon}</span><span>${label}</span>`; if (location.pathname === href) link.classList.add('active'); return link; };
  function render() {
    const root = document.getElementById('root');
    if (!root || !root.textContent.trim() || document.querySelector('input[type="password"]')) return;
    document.body.classList.add('admin-dashboard-layout');
    document.getElementById('authenticated-admin-menu-trigger')?.remove();
    document.getElementById('authenticated-admin-menu')?.remove();
    document.getElementById('authenticated-theme-toggle')?.remove();
    if (!document.getElementById(mobileToggleId)) { const toggle = document.createElement('button'); toggle.id = mobileToggleId; toggle.type = 'button'; toggle.setAttribute('aria-label', 'Open dashboard menu'); toggle.textContent = '☰'; toggle.onclick = () => document.getElementById(sidebarId)?.classList.add('open'); document.body.appendChild(toggle); }
    if (!document.getElementById(sidebarId)) {
      const aside = document.createElement('aside'); aside.id = sidebarId; aside.setAttribute('aria-label', 'Admin dashboard navigation');
      aside.innerHTML = `<div class="sidebar-brand"><span class="sidebar-mark">A</span><span>Attendance admin</span><button class="sidebar-close" type="button" aria-label="Close dashboard menu">×</button></div><div class="sidebar-section">Workspace</div><nav></nav><div class="sidebar-footer"><button id="sidebar-theme-toggle" type="button">🌙 Dark theme</button><a href="/">↪ Return to dashboard</a></div>`;
      aside.querySelector('nav').append(...links.map(makeLink));
      aside.querySelector('.sidebar-close').onclick = close;
      aside.querySelector('#sidebar-theme-toggle').onclick = () => { const dark = document.body.dataset.theme !== 'dark'; document.body.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('ghana-attendance-theme', dark ? 'dark' : 'light'); aside.querySelector('#sidebar-theme-toggle').textContent = dark ? '☀️ Light theme' : '🌙 Dark theme'; };
      document.body.appendChild(aside);
    }
    const themeButton = document.getElementById('sidebar-theme-toggle'); if (themeButton) themeButton.textContent = localStorage.getItem('ghana-attendance-theme') === 'dark' ? '☀️ Light theme' : '🌙 Dark theme';
    if (localStorage.getItem('ghana-attendance-theme') === 'dark') document.body.dataset.theme = 'dark';
    if (window.innerWidth <= 680 && !document.getElementById(backdropId)) { const backdrop = document.createElement('div'); backdrop.id = backdropId; backdrop.onclick = close; document.body.appendChild(backdrop); }
  }
  render();
  new MutationObserver(render).observe(document.getElementById('root') || document.body, { childList: true, subtree: true });
  window.setInterval(render, 700);
})();
