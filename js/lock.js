/*
 * The lock: the vault's door over the whole app until the phone knows its owner. The Android app listens for the
 * finger and keeps whether it is locked (MainActivity, the lock); this only shows the door, in a dark room, under one lamp,
 * above a fingerprint, which is the lock's one button and stands in the middle of the lower half. There are no words but why no finger
 * can be tried; what it asks is still there to be read out:
 *   finger()     it listens; a quick tap on the fingerprint asks for the phone's PIN instead (a finger that rests there is only being read)
 *   opened()     the light in the gap around the door turns green, the wheel turns, the rods draw back and the door swings
 *                open on the app, while the vault fades and the page comes in as it does after a tap
 *   wrong()      the light blinks red; nothing moves
 *   pin(say)     too many tries: only the PIN is left
 *   closed(say)  the sheet went away without a yes: why, if there is a reason; the fingerprint asks again
 * The door is solid (js/door.js); where the phone can't draw that, it is the icon's drawing, in flat layers (js/vault.js).
 * In a browser there is no lock.
 */
(function (root) {
  'use strict';
  const V = root.Vault, T = root.MonthI18n.T, $ = (s) => el.querySelector(s);
  const app = () => root.MonthAndroid || null;
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2, SIDE = 420, ACROSS = 620, LEFT = V.X - SIDE / 2, TOP = V.Y - SIDE / 2; // the square around the door, its middle in the middle; the solid one's canvas, with room to swing
  const part = (cls, inner) => `<svg class="${cls}" viewBox="${LEFT} ${TOP} ${SIDE} ${SIDE}">${inner}</svg>`;
  const el = document.getElementById('lock');
  const PRINT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.9 17.4C4.5 15.7 4.3 13.9 4.3 12V11A7.7 7.7 0 0 1 15.9 4.35M18.5 6.9A7.7 7.7 0 0 1 19.7 11V12.4C19.7 13.8 19.8 15 20.1 16.2M9.7 20.8C8.6 18.2 8.1 15.3 8.1 12.2V11A3.9 3.9 0 0 1 15.9 11V12.6C15.9 15 16.3 17 17.2 18.9M12 11V13C12 16 12.6 18.6 13.8 21"/></svg>';
  let locked = false, pin = false, listens = false, opening = null, comes = null, solid = null, back = null, going = 0, roomed = '', ticks = 0, last = 0, clock = 0, beat = 0; // clock: how long the light on the wall has moved, in seconds; beat: counts the pictures between two of the floor's

  function draw() {
    if (el.firstChild) return;
    el.innerHTML = `<div class="v-room" aria-hidden="true"><div class="v-wall"><canvas></canvas></div><div class="v-dark"></div>
        <div class="v-vault"><div class="v-cast"></div><canvas class="v-solid"></canvas></div></div>
      <div class="v-say"><button>${PRINT}</button><p role="status"></p></div>`;
    root.addEventListener('resize', fit);
    let down = 0;
    $('button').addEventListener('pointerdown', () => { down = root.performance.now(); });
    $('button').addEventListener('click', (e) => {
      if (opening || (listens && e.detail && root.performance.now() - down > 350)) return; // e.detail: 0 from a screen reader or a keyboard
      if (pin) app().lockPin(); else ask();
    });
    $('button').addEventListener('contextmenu', (e) => e.preventDefault());
    try { solid = root.Door.make($('.v-solid'), ACROSS, 1); } catch (e) { solid = null; }
    if (solid) {
      new ResizeObserver(() => { stands(); lit(); }).observe($('.v-solid'));
      $('.v-solid').addEventListener('webglcontextlost', flat); // the phone took the graphics back
    } else flat();
    const wall = $('.v-wall canvas');
    try { back = root.Door.room(wall); } catch (e) { back = null; }
    wall.addEventListener('webglcontextlost', () => { back = null; $('.v-wall').classList.remove('drawn'); wall.remove(); }); // the page's gradient again
  }
  /** Puts the door on the screen's own pixels, so that no edge of a layer falls between two and shows as a line. */
  function fit() {
    if (el.hidden) return;
    for (const k of ['side', 'at', 'mid', 'wide']) el.style.removeProperty('--' + k);
    const px = root.devicePixelRatio || 1, even = (v) => 2 * Math.round(v * px / 2) / px, room = $('.v-room').getBoundingClientRect(), side = even($('.v-vault').offsetWidth);
    const at = { side, wide: even(side * ACROSS / SIDE), mid: Math.round(room.left * px) / px, at: Math.round(room.top * px) / px };
    for (const k in at) el.style.setProperty('--' + k, at[k] + 'px');
    const now = [root.innerWidth, root.innerHeight, px, ...Object.values(at)].join();
    if (now === roomed) return;
    roomed = now;
    // it reaches 4 px past the screen (css/app.css)
    const drawn = !!back && back.place({ side, mid: at.mid + 4, at: at.at + 4 });
    $('.v-wall').classList.toggle('drawn', drawn);
    beat = 0;
    if (drawn) light();
  }
  /** The solid door, as it is now, and in the floor: `waits` where so little changes that the floor needs it only now and then. */
  function stands(next, waits) {
    if (!solid) return;
    const now = solid.show(next); // the floor takes the picture at once: the canvas doesn't keep it
    if (el.hidden) return; // it only remembers how it stands: the app is coming in, and has the phone to itself
    if (!waits) beat = 0;
    if (back && beat++ % 6 === 0) back.mirror($('.v-solid'), now);
  }
  /** The room's own picture, for this moment. */
  function lit() { if (back && !el.hidden) back.draw(clock); }
  /** The light thrown on the wall and the floor, and what of it reaches the door, as they are now. */
  function light() {
    const folds = root.Door.folds(clock);
    if (!going) stands({ folds }, true); // else the next picture of its movement shows it
    lit();
  }
  /** It moves while the lock is there to be seen, as the page's does (js/light.js): 30 pictures a second, none with reduced motion. */
  function plays() {
    if (ticks || el.hidden || document.hidden || !back || still()) return;
    last = 0;
    const tick = (now) => {
      ticks = 0;
      if (el.hidden || document.hidden || !back || still()) return;
      if (!last || now - last >= 29) { if (last) clock += Math.min(66, now - last) / 1000; last = now; if (!going) light(); }
      ticks = requestAnimationFrame(tick);
    };
    ticks = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', plays);
  function flat() {
    solid = null;
    if (!$('.v-solid')) return;
    $('.v-solid').remove();
    $('.v-vault').insertAdjacentHTML('beforeend', `<svg width="0" height="0" class="v-defs"><defs>${V.DEFS}</defs></svg>${part('v-frame', `${V.frame}<path class="v-groove" d="${V.groove}"/>`)}<div class="v-door" style="transform-origin:${((V.HINGE - LEFT) / SIDE * 100).toFixed(2)}% 50%">
      ${part('v-plate', V.face)}${V.RODS.map((t) => part('v-rod', V.rod(t))).join('')}${part('v-pivots', V.guides + V.arm + V.pivots)}${part('v-wheel', V.wheel)}</div>${part('v-hinges', V.hinges)}`);
  }
  /** What it says, to be read out, or for all to see where `shown`; and what the fingerprint asks for: 'ask' the finger again, or 'pin' the phone's PIN. */
  const say = (text, asks, shown) => {
    $('.v-say p').textContent = text || ''; $('.v-say p').classList.toggle('shown', !!shown);
    pin = asks === 'pin'; listens = pin && !shown;
    $('.v-say button').setAttribute('aria-label', T(pin ? 'Use screen lock' : 'Unlock'));
  };
  const silk = () => { if (root.Light) root.Light.place(); }; // the page's rests while the door is shut (js/light.js)
  function calm() {
    cancelAnimationFrame(going); going = 0;
    for (const a of el.getAnimations({ subtree: true })) a.cancel();
    el.classList.remove('bad', 'good', 'opening');
    stands({ turn: 0, swing: 0, back: 0, red: 0, green: 0 }); lit();
  }
  function ask() { calm(); say(''); try { app().lockAsk(); } catch (e) { closed(); } }

  /** Moves the solid door for so many ms: `pose` gives it at each moment. */
  function run(ms, pose) { // none: it moves no more
    const from = root.performance.now();
    let drew = -99;
    const step = (now) => {
      const t = Math.max(0, now - from), next = { ...pose(Math.min(t, ms)), folds: root.Door.folds(clock) };
      going = t < ms ? requestAnimationFrame(step) : 0;
      if (going && t - drew < 29) { if (solid) solid.show(next); return; } // the door at the screen's own pace; the room and the floor 30 times a second
      drew = t; stands(next); lit();
    };
    going = requestAnimationFrame(step);
  }
  const span = (t, from, ms) => Math.max(0, Math.min(1, (t - from) / ms));
  const ease = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2); // slow, quick, slow: a heavy thing
  const soft = (x) => x * x * (3 - 2 * x);

  /** Shuts the door over the app; `now` asks for the finger as well. */
  function show(now) {
    draw();
    if (opening) opening.stop();
    locked = true;
    el.hidden = false;
    fit(); calm(); say(''); plays();
    document.documentElement.classList.add('locked'); // nothing behind it can be seen, tapped or read out
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    silk();
    if (now !== false) ask();
    return true;
  }

  const SPIN = 400, SWING = 240, WIDE = 78, BACK = 18; // ms: the wheel, and when the door begins to swing; how far it does (degrees) and the rods draw back (units)
  const COMES = 440, FADE = 340; // ms: when the page starts to come in, and how long the vault takes to fade over it
  const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
  /** The door so many ms into its opening. */
  const pose = (t) => ({ green: soft(span(t, 0, 90)), turn: -ease(span(t, 0, SPIN)) * TAU, back: soft(span(t, 70, 220)) * BACK, swing: soft(span(t, SWING, COMES + FADE - SWING)) * WIDE * Math.PI / 180 });
  function opened() {
    if (!locked || opening) return;
    calm(); say('');
    const moves = [], timers = [];
    const move = (at, frames, from, ms, easing) => { if (at) moves.push(at.animate(frames, { duration: ms, delay: from, easing, fill: 'both' })); };
    const page = document.documentElement.classList;
    const light = () => { if (page.contains('locked')) { page.add('unseen'); page.remove('locked'); silk(); } }; // through the doorway, only the app's silk: its page has yet to come in
    let come = () => { come = () => {}; light(); page.remove('unseen'); if (comes) comes(); silk(); };
    const end = () => {
      if (!opening) return;
      opening = null; locked = false;
      timers.forEach(clearTimeout);
      come();
      el.hidden = true;
      moves.forEach((m) => m.cancel());
      calm();
      silk();
    };
    opening = { stop: end };
    el.classList.add('opening', 'good');
    try { app().feel('switch'); } catch (e) { /* an older app */ }
    if (still()) {
      stands({ green: 1 }); lit();
      timers.push(setTimeout(come, 200), setTimeout(end, 410));
      move(el, [{ opacity: 1 }, { opacity: 0 }], 200, 200, 'linear');
      return;
    }
    if (solid) run(COMES + FADE, pose);
    else {
      move($('.v-wheel'), [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], 0, SPIN, 'cubic-bezier(0.45, 0, 0.2, 1)');
      el.querySelectorAll('.v-rod').forEach((r, i) => {
        const a = V.RODS[i] * Math.PI / 180, far = -BACK / SIDE * 100;
        move(r, [{ transform: 'none' }, { transform: `translate(${(far * Math.cos(a)).toFixed(2)}%, ${(far * Math.sin(a)).toFixed(2)}%)` }], 70, 220, EASE);
      });
      move($('.v-door'), [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(-${WIDE}deg)` }], SWING, COMES + FADE - SWING, 'ease-in-out');
    }
    move($('.v-dark'), [{ opacity: 1 }, { opacity: 0 }], SWING + 40, 200, 'linear');
    move($('.v-cast'), [{ opacity: 1 }, { opacity: 0 }], SWING, 200, 'linear');
    move(el, [{ opacity: 1 }, { opacity: 0 }], COMES, FADE, EASE);
    timers.push(setTimeout(light, SWING), setTimeout(come, COMES), setTimeout(end, COMES + FADE + 10));
  }

  const BLINK = 400, TIMES = 3; // ms from one blink of the red light to the next, and how many
  const blinks = (t) => soft(span(t % BLINK, 0, 60)) * (1 - soft(span(t % BLINK, 200, 100)));
  /** The light blinks red; then it goes out, or stays on (`stays`) if there is nothing more to try. */
  function red(stays) {
    void el.offsetWidth; // so a second wrong finger blinks from the start again
    el.classList.add('bad');
    el.classList.toggle('stays', !!stays);
    if (!solid) return;
    if (still()) { stands({ red: 1 }); lit(); return; }
    run(BLINK * TIMES, (t) => ({ red: stays && t >= BLINK * (TIMES - 1) + 60 ? 1 : blinks(Math.min(t, BLINK * TIMES - 1)) }));
  }
  /** A finger the phone doesn't know. The sheet stays, so the next try is the finger again. */
  function wrong(text) {
    if (!locked || opening) return;
    calm();
    red();
    say(text || T('Not recognized. Try again.'), pin && 'pin');
  }

  /** It listens for the finger. */
  function finger() { if (locked && !opening) { calm(); say(T('Touch the fingerprint sensor.'), 'pin'); } }

  /** Not asking any more, and the app is still locked. */
  function closed(text, button = 'ask') {
    if (!locked || opening) return;
    calm();
    if (text) red(true);
    say(text || T('Bóveda is locked.'), button, !!text);
  }

  // a tap while it opens goes straight in
  el.addEventListener('pointerdown', () => { if (opening) opening.stop(); });

  root.Lock = { show, opened, finger, wrong, closed, pin: (text) => closed(text, 'pin'), get locked() { return locked; },
    /** `fn` brings the page in: each time the door opens, or at once when there is no lock. */
    whenOpen(fn) { comes = fn; if (!locked) fn(); } };
  try { if (app() && app().locked && app().locked()) show(); } catch (e) { /* an older app: no lock */ }
})(window);
