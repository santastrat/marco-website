/* Marco Music – einfacher, datensparsamer Besucherzaehler.
 * Auf jeder Seite nur ein gezählter Besuch je Browser und Kalendertag (Südtirol).
 * Keine IP-Adresse, Cookies oder eindeutige Nutzer-ID werden gespeichert/gesendet.
 */
(() => {
  'use strict';
  const page = document.currentScript?.dataset.page;
  if (page !== 'home' && page !== 'songrequest') return;

  const API = 'https://marco-music-requests.marco-vendramin.workers.dev';
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Europe/Rome', year:'numeric', month:'2-digit', day:'2-digit'
  }).format(new Date());
  const key = 'marco_stat_counted_' + page;
  let storage = null;
  try { storage = window.localStorage; }
  catch (_) { try { storage = window.sessionStorage; } catch (_) {} }
  try { if (storage && storage.getItem(key) === date) return; }
  catch (_) { storage = null; }

  fetch(API + '/analytics/visit', {
    method:'POST',
    mode:'cors',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({page}),
    cache:'no-store',
    credentials:'omit',
    keepalive:true
  }).then(response => {
    if (!response.ok) return;
    try { storage?.setItem(key,date); } catch (_) {}
  }).catch(() => {
    // Analyse darf Seitenaufrufe und Songwünsche niemals beeinträchtigen.
  });
})();
