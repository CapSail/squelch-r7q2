// "Get the app" card. Shown only in a normal browser tab (never when installed).
// Android/Chrome: one-tap Install via beforeinstallprompt. iPhone/iPad: Share → Add to Home Screen steps.
const KEY = 'squelch.installHide', HIDE_DAYS = 14;
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const hidden = () => { try { return Date.now() < +(localStorage.getItem(KEY) || 0); } catch { return false; } };

const SHARE = '<svg class="ia-share" viewBox="0 0 24 24" aria-label="Share icon"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

let deferred = null, card = null;

function build(kind) {
  if (card) card.remove();
  card = document.createElement('div');
  card.className = 'ia';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Get the SQUELCH app');
  const icon = '<img class="ia-icon" src="icon-192.png" alt="">';
  const head = `<div class="ia-txt"><b>Get the app</b><small>Full screen, works offline, lives on your home screen.</small></div>`;
  const x = '<button class="ia-x" aria-label="Not now">×</button>';
  card.innerHTML = kind === 'ios'
    ? `<div class="ia-row">${icon}${head}${x}</div><ol class="ia-steps"><li>Tap ${SHARE} <b>Share</b> in the browser bar</li><li>Scroll and tap <b>Add to Home Screen</b></li></ol>`
    : `<div class="ia-row">${icon}${head}<button class="ia-go">INSTALL</button>${x}</div>`;
  card.querySelector('.ia-x').onclick = () => { try { localStorage.setItem(KEY, String(Date.now() + HIDE_DAYS * 864e5)); } catch {} close(); };
  const go = card.querySelector('.ia-go');
  if (go) go.onclick = async () => {
    if (!deferred) return close();
    deferred.prompt();
    const { outcome } = await deferred.userChoice.catch(() => ({}));
    deferred = null;
    if (outcome === 'accepted') close(); else if (card) card.querySelector('.ia-go')?.remove();
  };
  document.body.appendChild(card);
  requestAnimationFrame(() => requestAnimationFrame(() => card && card.classList.add('show')));
}
function close() { if (!card) return; const c = card; card = null; c.classList.remove('show'); setTimeout(() => c.remove(), 350); }

// wait until the radio is powered on, then a few seconds more, so POWER and the first tune-in aren't covered
function offer(kind) {
  if (standalone() || hidden()) return;
  const off = document.getElementById('crtOff');
  const wait = () => off && !off.classList.contains('gone') ? setTimeout(wait, 500) : setTimeout(() => { if (!standalone() && !hidden() && !card) build(kind); }, 6000);
  wait();
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); const first = !deferred; deferred = e; if (first && !card) offer('android'); });
addEventListener('appinstalled', () => { deferred = null; close(); });
if (ios) offer('ios');

// test hook (local checks only)
window.__sqInstall = { show: k => build(k), close, get open() { return !!card; } };
