/* Marco Music – kleine private Besucherstatistik unter den Musikwünschen. */
(() => {
  'use strict';
  const dashboard = document.getElementById('dashboard');
  const updated = document.getElementById('visit-updated');
  if (!dashboard || !updated) return;
  const API = String(window.MARCO_CONFIG?.apiBase || '').replace(/\/+$/, '');
  const $ = (id) => document.getElementById(id);
  let fetching = false;
  let lastFetched = 0;

  function isLoggedIn() {
    return !dashboard.classList.contains('hidden') &&
      !!sessionStorage.getItem('marco_admin_password');
  }
  function value(key, number) {
    const el = $(key);
    if (el) el.textContent = new Intl.NumberFormat('de-IT').format(Number(number) || 0);
  }
  async function load(force = false) {
    if (!isLoggedIn() || document.hidden || !API || fetching) return;
    if (!force && Date.now() - lastFetched < 60000) return;
    fetching = true;
    const pin = sessionStorage.getItem('marco_admin_password');
    try {
      const res = await fetch(API + '/admin/visits', {
        method:'GET', cache:'no-store',
        headers:{'X-Admin-Pin':pin}, credentials:'omit'
      });
      if (!res.ok) throw Error(res.status === 404 ? 'Zuerst Cloudflare-Worker aktualisieren' : 'Nicht erreichbar');
      const data = await res.json();
      for (const p of ['home','songrequest']) {
        value(p + '-today',data[p]?.today);
        value(p + '-total',data[p]?.total);
      }
      lastFetched = Date.now();
      updated.textContent = 'Aktualisiert ' + new Date().toLocaleTimeString('de-IT',{hour:'2-digit',minute:'2-digit'});
    } catch (e) {
      updated.textContent = e.message || 'Verbindung prüfen';
    } finally { fetching = false; }
  }

  // Bestehende Anmeldelogik blendet #dashboard ein; hier nur mitlesen.
  const observer = new MutationObserver(() => { if (isLoggedIn()) void load(true); });
  observer.observe(dashboard,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',() => { if (!document.hidden) void load(true); });
  window.addEventListener('focus',() => { void load(); });
  const refresh = $('refresh');
  if (refresh) refresh.addEventListener('click',() => void load(true));
  setInterval(() => { if (!document.hidden) void load(); },60000);
  void load(true);
})();
