/* Marco Music – separate Besucherzaehlung. Keine Aenderung an Songwunsch-API oder Verwaltung. */
(() => {
  'use strict';
  const API = 'https://marco-visitor-test.marco-vendramin.workers.dev';
  const pathname = window.location.pathname.replace(/\/{2,}/g, '/');
  const page = (pathname === '/' || pathname === '/index.html') ? 'homepage'
    : (pathname === '/songrequest/' || pathname === '/songrequest/index.html') ? 'songrequest' : null;
  if (!page) return; // Datenschutzseite, Admin und Testseiten nicht zaehlen.

  function romeDate() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const value = (type) => parts.find((part) => part.type === type).value;
    return `${value('year')}-${value('month')}-${value('day')}`;
  }
  const key = 'mv-visitor-aggregated:v1:' + page + ':' + romeDate();
  try { if (localStorage.getItem(key) === 'done') return; } catch (_) { /* Speicher optional */ }

  fetch(API + '/visit', {
    method: 'POST', mode: 'cors', cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({page})
  }).then(async (response) => {
    if (!response.ok) return;
    const result = await response.json();
    if (result && result.ok) {
      try { localStorage.setItem(key, 'done'); } catch (_) { /* Browser ohne Speicher */ }
    }
  }).catch(() => { /* Statistik darf die Website nie stoeren. */ });
})();
