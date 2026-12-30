/*
 * The lock: the vault's door (js/vault.js) over the whole app until the phone knows its owner. The Android app asks for the
 * finger, in the system's own sheet at the bottom of the screen, and keeps whether it is locked (MainActivity, the lock);
 * this only draws the door above that sheet:
 *   opened()     the wheel turns, the rods draw back, the door swings on its hinges, and the app is there behind it
 *   wrong()      the wheel jerks against its rods, the door shakes and its groove glows red
 *   closed(say)  the sheet went away without a yes: why, if there is a reason, and a button to ask again
 * In a browser there is no lock. All that moves is a layer of its own, so the phone's graphics chip does the work.
 */
(function (root) {
  'use strict';
  const V = root.Vault, T = root.MonthI18n.T, $ = (s) => el.querySelector(s);
  const app = () => root.MonthAndroid || null;
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIDE = 420, LEFT = V.X - SIDE / 2, TOP = V.Y - SIDE / 2; // the square around the door, its middle in the middle
  const part = (cls, inner) => `<svg class="${cls}" viewBox="${LEFT} ${TOP} ${SIDE} ${SIDE}">${inner}</svg>`;
  const el = document.getElementById('lock');
  let locked = false, opening = null, behind = null;

  function draw() {
    if (el.firstChild) return;
    el.innerHTML = `<svg width="0" height="0" class="v-defs" aria-hidden="true"><defs>${V.DEFS}</defs></svg>
      <div class="v-room" aria-hidden="true"><div class="v-wall"></div><div class="v-dark"></div>
        <div class="v-shake"><div class="v-red"></div>
          <div class="v-door" style="transform-origin:${((V.HINGE - LEFT) / SIDE * 100).toFixed(2)}% 50%">
            <i class="v-edge"></i><i class="v-edge"></i><i class="v-edge"></i>
            ${part('v-plate', `${V.face}<path class="v-groove" d="${V.groove}"/>${V.arm}`)}${V.RODS.map((t) => part('v-rod', V.rod(t))).join('')}${part('v-pivots', V.pivots)}${part('v-wheel', V.wheel)}</div>
          ${part('v-hinges', V.hinges)}</div></div>
      <div class="v-say"><p role="status"></p><button class="btn lit" hidden>${T('Unlock')}</button></div>`;
    $('button').addEventListener('click', ask);
  }
  const say = (text, button) => { $('.v-say p').textContent = text || ''; $('.v-say button').hidden = !button; };
  const calm = () => { for (const a of el.getAnimations({ subtree: true })) a.cancel(); el.classList.remove('bad'); };
  function ask() { calm(); say(''); try { app().lockAsk(); } catch (e) { closed(); } }

  /** Shuts the door over the app; `now` asks for the finger as well. */
  function show(now) {
    draw();
    if (opening) opening.stop();
    calm(); say('');
    locked = true;
    el.hidden = false;
    document.documentElement.classList.add('locked'); // nothing behind it can be seen, tapped or read out
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (now !== false) ask();
    return true;
  }

  const SPIN = 640, DRAW = 220, SWING = 560, IN = 1040, END = 1560; // ms: the wheel; when the rods, the door and the way in begin; all of it
  function opened() {
    if (!locked || opening) return;
    calm(); say('');
    const moves = [], timers = [];
    const move = (at, frames, from, ms, easing) => { if (at) moves.push(at.animate(frames, { duration: ms, delay: from, easing, fill: 'both' })); };
    const reveal = () => { document.documentElement.classList.remove('locked'); if (behind) { const f = behind; behind = null; f(); } };
    const end = () => {
      if (!opening) return;
      opening = null; locked = false;
      timers.forEach(clearTimeout);
      reveal();
      el.hidden = true;
      moves.forEach((m) => m.cancel());
    };
    opening = { stop: end };
    if (still()) {
      reveal();
      move(el, [{ opacity: 1 }, { opacity: 0 }], 0, 200, 'linear');
      timers.push(setTimeout(end, 210));
      return;
    }
    move($('.v-wheel'), [{ transform: 'rotate(0deg)' }, { transform: 'rotate(420deg)' }], 0, SPIN, 'cubic-bezier(0.45, 0, 0.2, 1)');
    el.querySelectorAll('.v-rod').forEach((r, i) => {
      const a = V.RODS[i] * Math.PI / 180, far = -9; // % of the square, back toward the middle
      move(r, [{ transform: 'none' }, { transform: `translate(${(far * Math.cos(a)).toFixed(2)}%, ${(far * Math.sin(a)).toFixed(2)}%)` }], DRAW, 340, 'cubic-bezier(0.4, 0, 0.2, 1)');
    });
    move($('.v-door'), [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-82deg)' }], SWING, 760, 'cubic-bezier(0.5, 0, 0.25, 1)');
    move($('.v-dark'), [{ opacity: 1 }, { opacity: 0 }], SWING + 220, 380, 'ease-in-out');
    move($('.v-room'), [{ transform: 'scale(1)' }, { transform: 'scale(5.2)' }], IN, END - IN, 'cubic-bezier(0.55, 0, 0.6, 1)');
    move(el, [{ opacity: 1 }, { opacity: 0 }], END - 200, 200, 'linear');
    try { app().feel('switch'); } catch (e) { /* an older app */ }
    timers.push(setTimeout(reveal, SWING + 160), setTimeout(end, END + 20));
  }

  /** A finger the phone doesn't know. The sheet stays, so the next try is the finger again. */
  function wrong(text) {
    if (!locked || opening) return;
    calm();
    void el.offsetWidth; // so a second wrong finger glows from the start again
    el.classList.add('bad');
    say(text || T('Not recognized. Try again.'));
    if (still()) return;
    $('.v-shake').animate([0, -9, 8, -6, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 460, easing: 'ease-out' });
    $('.v-wheel').animate([0, 17, -5, 8, 0].map((r) => ({ transform: `rotate(${r}deg)` })), { duration: 460, easing: 'ease-out' });
  }

  /** The sheet is gone and the app is still locked. */
  function closed(text) {
    if (!locked || opening) return;
    calm();
    if (text) el.classList.add('bad');
    say(text || T('Budgetwise is locked.'), true);
  }

  // a tap while it opens goes straight in
  el.addEventListener('pointerdown', () => { if (opening) opening.stop(); });

  root.Lock = { show, opened, wrong, closed, get locked() { return locked; },
    /** Runs `fn` as the door opens, or at once when there is no lock: the first page comes in then, not unseen. */
    whenOpen(fn) { if (locked) behind = fn; else fn(); } };
  try { if (app() && app().locked && app().locked()) show(); } catch (e) { /* an older app: no lock */ }
})(window);
