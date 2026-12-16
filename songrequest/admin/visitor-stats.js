/* Marco Music: Besucherstatistik in der bestehenden Verwaltung.
 * Eigenstaendige Erweiterung; admin.js, wake-lock.js und Song-Request-API bleiben unveraendert.
 */
(() => {
  'use strict';

  const API = 'https://marco-visitor-test.marco-vendramin.workers.dev';
  const STORAGE_KEY = 'marco-visitor-stats-secret-v1';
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
    .mvstats-auth{display:grid;gap:8px;margin-top:14px}
    .mvstats-auth label{font-size:13px;color:#c5c7bb}
    .mvstats-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
    .mvstats-actions .action{margin:0}
    .mvstats-message{margin:11px 0 0;color:#c5c7bb;font-size:12px;line-height:1.5}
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
    <div id="mvstats-auth" class="mvstats-auth">
      <label for="mvstats-password">Separates Statistikpasswort (STATS_SECRET)</label>
      <input id="mvstats-password" class="field" type="password" autocomplete="off" placeholder="Statistikpasswort eingeben">
      <div class="mvstats-actions"><button type="button" class="action secondary" id="mvstats-login">Zahlen anzeigen</button></div>
    </div>
    <div class="mvstats-actions hidden" id="mvstats-refresh-wrap">
      <button type="button" class="action secondary" id="mvstats-refresh">Statistik aktualisieren</button>
    </div>
    <p class="mvstats-message" id="mvstats-status" role="status" aria-live="polite">Gezählt werden Browser-Besuche, keine exakt identifizierten Personen.</p>
  `;
  logoutButton.insertAdjacentElement('afterend', panel);

  const $ = id => document.getElementById(id);
  const authBox = $('mvstats-auth');
  const passwordInput = $('mvstats-password');
  const refreshWrap = $('mvstats-refresh-wrap');
  const status = $('mvstats-status');
  let secret = '';
  let busy = false;
  try { secret = sessionStorage.getItem(STORAGE_KEY) || ''; } catch (_) { /* Speicher optional */ }

  function adminVisible() {
    return !dashboard.classList.contains('hidden') && !document.hidden;
  }
  function updateControls() {
    authBox.classList.toggle('hidden', !!secret);
    refreshWrap.classList.toggle('hidden', !secret);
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
    if (!secret || !adminVisible() || busy) return;
    busy = true;
    status.textContent = 'Statistik wird aktualisiert …';
    try {
      const response = await fetch(API + '/stats', {
        method:'GET',
        headers:{'Authorization':'Bearer ' + secret},
        cache:'no-store'
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        if (response.status === 401) {
          secret = '';
          try { sessionStorage.removeItem(STORAGE_KEY); } catch (_) { /* Speicher optional */ }
          updateControls();
          clearNumbers();
          throw new Error('Das Statistikpasswort ist nicht richtig.');
        }
        throw new Error(data.error || 'Serverfehler');
      }
      for (const [prefix, key] of [['home','homepage'], ['song','songrequest']]) {
        const values = (data.pages && data.pages[key]) || {today:0,total:0};
        $('mvstats-' + prefix + '-today').textContent = formatNumber(values.today);
        $('mvstats-' + prefix + '-total').textContent = formatNumber(values.total);
      }
      status.textContent = 'Stand: ' + new Date().toLocaleTimeString('de-IT', {hour:'2-digit',minute:'2-digit'}) + ' · Browser je Seite maximal einmal täglich.';
    } catch (error) {
      status.textContent = 'Statistik nicht verfügbar: ' + error.message;
    } finally {
      busy = false;
    }
  }
  async function signIn() {
    const entry = passwordInput.value.trim();
    if (!entry || !adminVisible()) return;
    secret = entry;
    passwordInput.value = '';
    try { sessionStorage.setItem(STORAGE_KEY, entry); } catch (_) { /* Speicher optional */ }
    updateControls();
    await loadStats();
  }
  $('mvstats-login').addEventListener('click', () => void signIn());
  passwordInput.addEventListener('keydown', event => { if (event.key === 'Enter') void signIn(); });
  $('mvstats-refresh').addEventListener('click', () => void loadStats());
  logoutButton.addEventListener('click', () => {
    secret = '';
    try { sessionStorage.removeItem(STORAGE_KEY); } catch (_) { /* Speicher optional */ }
    clearNumbers();
    status.textContent = 'Gezählt werden Browser-Besuche, keine exakt identifizierten Personen.';
    updateControls();
  });
  const observer = new MutationObserver(() => { if (secret) void loadStats(); });
  observer.observe(dashboard, {attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange', () => {if (secret) void loadStats();});
  window.addEventListener('focus', () => {if (secret) void loadStats();});
  setInterval(() => {if (secret) void loadStats();}, 60000);
  updateControls();
  if (secret) void loadStats();
})();
