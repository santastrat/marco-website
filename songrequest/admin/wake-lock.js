/* Marco Music – kleine, eigenständige Screen-Wake-Lock-Erweiterung.
 * Keine Änderungen an der Songliste, den Admin-Requests oder am Worker.
 */
(() => {
  'use strict';

  const toggle = document.getElementById('keep-screen-awake');
  const status = document.getElementById('wake-status');
  const dashboard = document.getElementById('dashboard');
  if (!toggle || !status || !dashboard) return;

  const STORAGE_KEY = 'marco_admin_keep_screen_awake';
  const supported = !!(navigator.wakeLock && typeof navigator.wakeLock.request === 'function');
  let requested = false;
  let sentinel = null;
  let pending = null;
  let retryAfterPending = false;
  let generation = 0;
  let lastError = false;
  let saveFailed = false;

  try {
    requested = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_) {
    // Im privaten Browsermodus kann lokaler Speicher eingeschränkt sein.
  }
  toggle.checked = requested;

  function adminOpen() {
    return !dashboard.classList.contains('hidden');
  }
  function mayHold() {
    return requested && supported && !document.hidden && adminOpen();
  }
  function showState() {
    if (!supported) {
      status.textContent = 'Dieser Browser unterstützt „Bildschirm aktiv halten“ nicht.';
      return;
    }
    if (!requested) {
      status.textContent = 'Aus';
    } else if (sentinel && !sentinel.released) {
      status.textContent = 'Aktiv – der Bildschirm bleibt bei geöffneter Seite an.';
    } else if (!adminOpen()) {
      status.textContent = 'Bereit – wird nach der Anmeldung aktiviert.';
    } else if (document.hidden) {
      status.textContent = 'Pausiert – wird beim Zurückkehren erneut aktiviert.';
    } else if (pending) {
      status.textContent = 'Bildschirm wird aktiv gehalten …';
    } else if (lastError) {
      status.textContent = 'Nicht aktiv. Bitte Schalter kurz aus- und wieder einschalten.';
    } else {
      status.textContent = 'Wird beim Öffnen der Seite automatisch aktiviert.';
    }
    if (saveFailed) status.textContent += ' (Speichern in diesem Browser nicht möglich.)';
  }

  async function releaseLock() {
    // Laufende Anforderung darf nach dem Ausschalten nicht mehr wirksam werden.
    generation++;
    const old = sentinel;
    sentinel = null;
    showState();
    if (old && !old.released) {
      try { await old.release(); } catch (_) { /* Bereits vom System freigegeben. */ }
    }
  }

  async function acquireLock() {
    if (pending) {
      if (mayHold()) retryAfterPending = true;
      showState();
      return;
    }
    if (!mayHold() || (sentinel && !sentinel.released)) {
      showState();
      return;
    }
    const requestGeneration = generation;
    lastError = false;
    // Für Safari wichtig: request() ohne vorangestellte asynchrone Arbeit starten.
    const work = navigator.wakeLock.request('screen');
    pending = work;
    showState();
    try {
      const granted = await work;
      if (requestGeneration !== generation || !mayHold()) {
        try { await granted.release(); } catch (_) {}
        return;
      }
      sentinel = granted;
      granted.addEventListener('release', () => {
        if (sentinel !== granted) return;
        sentinel = null;
        if (mayHold()) lastError = true;
        // iOS kann das Wake Lock beim Sperren, App-Wechsel oder Stromsparen entziehen.
        // Keine endlose Retry-Schleife: nächstes focus/pageshow/visibilitychange versucht es erneut.
        showState();
      }, { once: true });
    } catch (error) {
      if (requestGeneration === generation && mayHold()) {
        lastError = true;
      }
    } finally {
      if (pending === work) pending = null;
      showState();
      // Falls ein Hintergrund-Wake-Lock noch angefordert wurde, bevor die Seite
      // wieder sichtbar wurde, erfolgt genau ein neuer Versuch.
      if (retryAfterPending) {
        retryAfterPending = false;
        if (mayHold() && !sentinel) void acquireLock();
      }
    }
  }

  function resumeIfPossible() {
    if (mayHold()) void acquireLock();
    else showState();
  }

  toggle.addEventListener('change', () => {
    requested = toggle.checked;
    lastError = false;
    try {
      localStorage.setItem(STORAGE_KEY, requested ? '1' : '0');
      saveFailed = false;
    } catch (_) {
      saveFailed = true;
    }
    if (requested) {
      // Direkt aus der Nutzerinteraktion starten (iOS-Berechtigung).
      void acquireLock();
    } else {
      void releaseLock();
    }
    showState();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void releaseLock();
    else resumeIfPossible();
  });
  window.addEventListener('pageshow', resumeIfPossible);
  window.addEventListener('focus', resumeIfPossible);
  window.addEventListener('pagehide', () => { void releaseLock(); });

  // Bestehende Anmeldung blendet #dashboard ein/aus; automatisch darauf reagieren.
  const observer = new MutationObserver(() => {
    if (adminOpen()) resumeIfPossible();
    else void releaseLock();
  });
  observer.observe(dashboard, { attributes: true, attributeFilter: ['class'] });

  if (!supported) toggle.disabled = true;
  showState();
  resumeIfPossible();
})();
