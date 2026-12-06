// Match loading screen (user 12-06): once a multiplayer game is matched, before walking into the arena, the players'
// medals face off - the other team on the left, my team on the right, VS in the middle - over one of three backdrops
// picked at random, while the gauge at the bottom follows the real preparation steps (server, court, players, a
// short settle). When every step holds, the gauge fills and park.js plays the arena door animation.
//   showMatchLoading(el, {them, us, kind, steps, cardFace, cancelled, minMs, maxMs}) -> Promise<true | false>
//     them / us: [{name, tier}] (tier = tier name), steps: [{label, done: () => boolean}], cancelled: () => boolean
// Backdrops (user 12-06): the user's reference pictures themselves, with their menu buttons and user chip painted
// out - lobby/park/vs-tunnel.webp (players walking down the tunnel to court 01), vs-callroom.webp (tiled call room,
// the board left blank) and vs-entrance.webp (the park arena at dusk). One is picked at random per match. (The red-vs-
// blue picture was dropped at the user's request, 12-06 3rd.)

export const BACKDROPS = ['tunnel', 'callroom', 'entrance'];
const backdropUrl = kind => `/lobby/park/vs-${kind}.webp`;

function backdrop(el, kind) {
  el.className = 'vs-bg bg-' + kind;
  el.innerHTML = `<div class="vs-photo" style="background-image:url(${backdropUrl(kind)})"></div>`;
}

const card = (cardFace, p, side, i) => `<div class="vs-medal ${side}" style="--i:${i}"><div class="vs-card">${cardFace(p.name, p.tier)}</div></div>`;

export function showMatchLoading(el, {them, us, kind, steps, cardFace, cancelled = () => false, minMs = 2600, maxMs = 20000, pick = Math.random}) {
  const backdropKind = BACKDROPS[Math.floor(pick() * BACKDROPS.length) % BACKDROPS.length];
  backdrop(el.querySelector('.vs-bg'), backdropKind);
  el.dataset.backdrop = backdropKind;
  el.querySelector('.vs-team.them').innerHTML = them.map((p, i) => card(cardFace, p, 'them', i)).join('');
  el.querySelector('.vs-team.us').innerHTML = us.map((p, i) => card(cardFace, p, 'us', i)).join('');
  el.querySelector('.vs-kind').textContent = kind;
  el.classList.toggle('doubles', Math.max(them.length, us.length) > 1);
  const fill = el.querySelector('.vs-fill'), pct = el.querySelector('.vs-pct'), label = el.querySelector('.vs-step');
  el.hidden = false;
  for (const n of el.querySelectorAll('.vs-medal,.vs-mid')) { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }
  const t0 = performance.now();
  return new Promise(resolve => {
    let shown = 0, doneAt = null;
    const frame = now => {
      if (cancelled()) { el.hidden = true; resolve(false); return; }
      const ready = steps.findIndex(s => !s.done()), count = ready < 0 ? steps.length : ready;
      // The gauge never runs ahead of the real steps; it eases toward the next step's share.
      const target = count >= steps.length ? (now - t0 >= minMs ? 100 : 96) : Math.min(94, (count + .6) / steps.length * 100);
      shown += (target - shown) * .08;
      fill.style.width = shown.toFixed(1) + '%'; pct.textContent = Math.floor(shown) + '%';
      label.textContent = count >= steps.length ? '입장 준비 완료!' : steps[count].label + '…';
      if (target === 100 && shown > 99.3) { doneAt ??= now; if (now - doneAt > 300) { resolve(true); return; } }
      if (now - t0 > maxMs) { resolve(count >= steps.length - 1); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
export const hideMatchLoading = el => { el.hidden = true; };
