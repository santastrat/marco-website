/* Marco Music – Besucherstatistik ohne zweites Passwort.
 * Kleiner Zusatz fuer die bestehende Songwunsch-Verwaltung.
 * admin.js, wake-lock.js, Songwunsch-Worker und Admin-PIN bleiben unveraendert.
 * Verwendet ausschliesslich den separaten Besucher-Worker /stats-summary.
 */
(() => {
  'use strict';
  const API = 'https://marco-visitor-test.marco-vendramin.workers.dev';
  const dashboard = document.getElementById('dashboard');
  const logoutButton = document.getElementById('logout');
  if (!dashboard || !logoutButton || document.getElementById('marco-visitor-stats')) return;

  const css = document.createElement('style');
  css.textContent = `
    .mvstats-panel{margin-top:20px}
    .mvstats-panel h2{margin-bottom:13px}
    .mvstats-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .mvstats-card{background:rgba(255,255,255,.055);border:1px solid rgba(215,178,94,.22);border-radius:11px;padding:14px}
    .mvstats-title{font-size:13px;color:#dac48c;margin-bottom:12px;line-height:1.35}
    .mvstats-values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .mvstats-number{font-size:26px;font-weight:650;color:#fff;line-height:1.2;font-variant-numeric:tabular-nums}
    .mvstats-caption{font-size:12px;color:#c5c7bb;margin-top:3px}
    .mvstats-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
    .mvstats-actions .action{margin:0}
    .mvstats-message{margin:11px 0 0;color:#c5c7bb;font-size:12px;line-height:1.5}

    /* Nur einzelne Songwuensche hell hervorheben – die Verwaltung bleibt dunkel. */
    #requests .request{background:linear-gradient(145deg,#fffdfa 0%,#f2eddf 100%);color:#20251d;border:1px solid #dcc693;border-left:4px solid #d7b25e;border-radius:11px;padding:14px 13px;box-shadow:0 6px 20px rgba(0,0,0,.22)}
    #requests .request strong{display:block;color:#1d241c;font-size:16px;font-weight:700;line-height:1.35}
    #requests .request .meta{color:#596057;font-size:12px;line-height:1.45;margin-top:5px}
    #requests .request .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
    #requests .request button{border:1px solid #a68a50;border-radius:9px;background:#c1a05b;color:#1b2019;padding:7px 10px;font-size:12px}
    #requests .request button:hover:not(:disabled){background:#d7b25e}
    #requests .request button:disabled{opacity:.5}
    #requests .request .played-button{min-height:44px;min-width:134px;font-size:14px;font-weight:650;cursor:pointer;touch-action:manipulation}
    #requests .request .played-button:focus-visible{outline:2px solid #8a6421;outline-offset:3px}
    @media(max-width:480px){.mvstats-grid{grid-template-columns:1fr}}
  `;
  document.head.append(css);

  const panel = document.createElement('section');
  panel.id = 'marco-visitor-stats';
  panel.className = 'panel mvstats-panel';
  panel.setAttribute('aria-label', 'Besucherstatistik');
  panel.innerHTML = `
    <h2>Besucherstatistik</h2>
    <div class="mvstats-grid">
      <div class="mvstats-card">
        <div class="mvstats-title">marco-music.it</div>
        <div class="mvstats-values">
          <div><div class="mvstats-number" id="mvstats-home-today">–</div><div class="mvstats-caption">Heute</div></div>
          <div><div class="mvstats-number" id="mvstats-home-total">–</div><div class="mvstats-caption">Gesamt</div></div>
        </div>
      </div>
      <div class="mvstats-card">
        <div class="mvstats-title">Musikwunschseite</div>
        <div class="mvstats-values">
          <div><div class="mvstats-number" id="mvstats-song-today">–</div><div class="mvstats-caption">Heute</div></div>
          <div><div class="mvstats-number" id="mvstats-song-total">–</div><div class="mvstats-caption">Gesamt</div></div>
        </div>
      </div>
    </div>
    <div class="mvstats-actions"><button type="button" class="action secondary" id="mvstats-refresh">Statistik aktualisieren</button></div>
    <p class="mvstats-message" id="mvstats-status" role="status" aria-live="polite">Gezählt werden Browser-Besuche, keine exakt identifizierten Personen.</p>
  `;
  logoutButton.insertAdjacentElement('afterend', panel);

  const $ = id => document.getElementById(id);
  const status = $('mvstats-status');
  let busy = false;

  function adminVisible() {
    return !dashboard.classList.contains('hidden') && !document.hidden;
  }
  function clearNumbers() {
    for (const id of ['mvstats-home-today','mvstats-home-total','mvstats-song-today','mvstats-song-total']) {
      $(id).textContent = '–';
    }
  }
  function formatNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n.toLocaleString('de-IT') : '–';
  }
  async function loadStats() {
    if (!adminVisible() || busy) return;
    busy = true;
    status.textContent = 'Statistik wird aktualisiert …';
    try {
      const response = await fetch(API + '/stats-summary', {method:'GET',cache:'no-store'});
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Serverfehler');
      if (!adminVisible()) return;
      for (const [prefix, key] of [['home','homepage'], ['song','songrequest']]) {
        const values = (data.pages && data.pages[key]) || {today:0,total:0};
        $('mvstats-' + prefix + '-today').textContent = formatNumber(values.today);
        $('mvstats-' + prefix + '-total').textContent = formatNumber(values.total);
      }
      status.textContent = 'Stand: ' + new Date().toLocaleTimeString('de-IT',{hour:'2-digit',minute:'2-digit'}) + ' · Browser je Seite maximal einmal täglich.';
    } catch (error) {
      if (adminVisible()) status.textContent = 'Statistik nicht verfügbar: ' + error.message;
    } finally {
      busy = false;
    }
  }
  $('mvstats-refresh').addEventListener('click', () => void loadStats());
  logoutButton.addEventListener('click', () => {
    clearNumbers();
    status.textContent = 'Gezählt werden Browser-Besuche, keine exakt identifizierten Personen.';
  });
  const observer = new MutationObserver(() => {
    if (adminVisible()) void loadStats();
  });
  observer.observe(dashboard, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', () => {if (adminVisible()) void loadStats();});
  window.addEventListener('focus', () => {if (adminVisible()) void loadStats();});
  setInterval(() => {if (adminVisible()) void loadStats();}, 60000);
  if (adminVisible()) void loadStats();
})();
