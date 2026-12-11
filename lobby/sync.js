// Account data sync (12-02). A signed-in player's settings, tutorial calibration and achievements are saved on the
// account (server: /api/account/data, Cloudflare D1) so they follow the player to another browser or device.
// Guests keep everything in this browser only, as before.
//   - On sign-in the lobby pulls the account copy: the newer side wins for settings and calibration, achievements merge.
//   - Every local change queues a push (debounced); it is skipped for guests.
const KEYS = ['astra-third-settings', 'astra-mobile-settings', 'astra-doubles-settings', 'astra-calibration', 'astra-court-achievements', 'astra-equipment'];
const SIGNED = 'astra-account', CHANGED = 'astra-sync-changed';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const parse = v => { try { return JSON.parse(v); } catch { return null; } };

export function markSignedIn(name) { set(SIGNED, name || null); if (!name) set(CHANGED, null); }
export const signedIn = () => Boolean(get(SIGNED));

function collect() {
  const keys = {};
  for (const k of KEYS) { const v = parse(get(k)); if (v != null) keys[k] = v; }
  return {v: 1, keys};
}
// Achievements: keep every unlocked one, with the earliest time.
function mergeAchievements(a = {}, b = {}) {
  const out = {...a};
  for (const [k, t] of Object.entries(b || {})) out[k] = out[k] ? Math.min(out[k], t) : t;
  return out;
}

let timer = null;
export function queueSync(delay = 800) {
  set(CHANGED, String(Date.now()));
  if (!signedIn()) return;
  clearTimeout(timer); timer = setTimeout(pushNow, delay);
}
export async function pushNow() {
  clearTimeout(timer); timer = null;
  if (!signedIn()) return false;
  try {
    const r = await fetch('/api/account/data', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(collect()), keepalive: true});
    if (r.status === 401) markSignedIn(null);
    return r.ok;
  } catch { return false; }
}
// After sign-in (or on lobby load while signed in): bring the account copy into this browser.
export async function pullAccountData() {
  if (!signedIn()) return null;
  let remote;
  try {
    const r = await fetch('/api/account/data', {cache: 'no-store', signal: AbortSignal.timeout?.(10000)});   // 12-08: no endless wait
    if (r.status === 401) { markSignedIn(null); return null; }
    if (!r.ok || !r.headers.get('Content-Type')?.includes('application/json')) return null;
    remote = await r.json();
  } catch { return null; }
  const theirs = remote?.data?.keys ?? {}, localChanged = Number(get(CHANGED)) || 0;
  const remoteWins = remote?.updated != null && remote.updated >= localChanged;
  for (const k of KEYS) {
    if (k === 'astra-court-achievements') {
      const merged = mergeAchievements(parse(get(k)) ?? {}, theirs[k]);
      if (Object.keys(merged).length) set(k, JSON.stringify(merged));
    } else if (remoteWins && theirs[k] != null) set(k, JSON.stringify(theirs[k]));
  }
  // The account then holds the merged copy (this browser's settings when it changed more recently, plus every
  // achievement from both sides).
  await pushNow();
  return remote;
}
