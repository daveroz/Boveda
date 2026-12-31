/*
 * The lock: the vault's door over the whole app until the phone knows its owner. The Android app listens for the
 * finger and keeps whether it is locked (MainActivity, the lock); this only shows the door, in a dark room, under one lamp,
 * above the place of the sensor, or of the phone's own sheet where it shows one:
 *   finger()     it listens: says so, and offers the phone's PIN
 *   opened()     the wheel turns, the rods draw back out of the frame and the door swings wide on the app;
 *                the eye goes in, and all of it falls to grain, which gathers into the page (js/grain.js)
 *   wrong()      the wheel jerks against its rods, the door shakes and the gap around it lights red
 *   pin(say)     too many tries: only the PIN is left
 *   closed(say)  the sheet went away without a yes: why, if there is a reason, and a button to ask again
 * The door is solid (js/door.js); where the phone can't draw that, it is the icon's drawing, in flat layers (js/vault.js).
 * In a browser there is no lock.
 */
(function (root) {
  'use strict';
  const V = root.Vault, T = root.MonthI18n.T, $ = (s) => el.querySelector(s);
  const app = () => root.MonthAndroid || null;
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIDE = 420, ACROSS = 620, LEFT = V.X - SIDE / 2, TOP = V.Y - SIDE / 2; // the square around the door, its middle in the middle; the solid one's canvas, with room to swing
  const part = (cls, inner) => `<svg class="${cls}" viewBox="${LEFT} ${TOP} ${SIDE} ${SIDE}">${inner}</svg>`;
  const el = document.getElementById('lock');
  let locked = false, pin = false, opening = null, behind = null, filling = null, hollow = false, solid = null, wall = false, grain = null, ready = false, at = null, round = 0, going = 0, roomed = '';

  function draw() {
    if (el.firstChild) return;
    el.innerHTML = `<div class="v-room" aria-hidden="true"><div class="v-wall"><canvas></canvas></div><div class="v-dark"></div>
        <div class="v-shake"><div class="v-cast"></div><canvas class="v-solid"></canvas></div></div>
      <div class="v-say"><p role="status"></p><button class="btn lit" hidden>${T('Unlock')}</button></div><canvas class="v-grain" hidden></canvas>`;
    root.addEventListener('resize', fit);
    $('button').addEventListener('click', () => { if (pin) app().lockPin(); else ask(); });
    try { solid = root.Door.make($('.v-solid'), ACROSS, 1); } catch (e) { solid = null; }
    try { grain = solid && !still() ? root.Grain.make($('.v-grain')) : null; } catch (e) { grain = null; }
    $('.v-grain').addEventListener('webglcontextlost', () => { grain = null; ready = false; });
    if (solid) {
      new ResizeObserver(() => solid && solid.show()).observe($('.v-solid'));
      $('.v-solid').addEventListener('webglcontextlost', flat); // the phone took the graphics back
    } else flat();
  }
  /** Puts the door on the screen's own pixels, so that no edge of a layer falls between two and shows as a line. */
  function fit() {
    if (el.hidden) return;
    for (const k of ['side', 'at', 'mid', 'wide']) el.style.removeProperty('--' + k);
    const px = root.devicePixelRatio || 1, even = (v) => 2 * Math.round(v * px / 2) / px, room = $('.v-room').getBoundingClientRect(), side = even($('.v-shake').offsetWidth);
    at = { side, wide: even(side * ACROSS / SIDE), mid: Math.round(room.left * px) / px, at: Math.round(room.top * px) / px };
    for (const k in at) el.style.setProperty('--' + k, at[k] + 'px');
    const now = [root.innerWidth, root.innerHeight, px, ...Object.values(at)].join();
    if (now === roomed) return;
    roomed = now;
    try { wall = root.Door.room($('.v-wall canvas'), { side, mid: at.mid + 4, at: at.at + 4 }); } catch (e) { wall = false; } // it reaches 4 px past the screen (css/app.css)
    $('.v-wall').classList.toggle('drawn', wall);
    prepare();
  }
  const whole = () => ({ w: root.innerWidth, h: root.innerHeight, x: at.mid, y: at.at, wide: at.wide });
  /** While it waits for the finger it makes the two pictures the grain goes between: the vault at the moment it falls, and the page. */
  function prepare() {
    const mine = ++round;
    ready = false;
    if (!grain || !wall || still()) return;
    const later = (fn, ms) => setTimeout(() => { if (mine === round && locked && !opening) fn(); }, ms);
    const go = async () => {
      if (root.Light && !root.Light.ready()) { later(go, 120); return; } // its silk is on its way
      try {
        const without = filling ? filling.without() : '', page = await root.Grain.page(without);
        if (mine !== round || !locked || opening) return;
        hollow = !!without;
        const vault = Object.assign(document.createElement('canvas'), { width: page.width, height: page.height }), pen = vault.getContext('2d'), k = page.width / root.innerWidth, last = pose(IN), z = zoom(last.near), was = solid.now;
        pen.fillStyle = getComputedStyle(document.body).backgroundColor; pen.fillRect(0, 0, vault.width, vault.height);
        const lay = (picture, x, y, w, h) => pen.drawImage(picture, x * k, y * k, w * k, h * k), room = $('.v-wall canvas');
        root.Grain.silk(pen, k);
        lay(room, at.mid - (at.mid + 4) * z, at.at - (at.at + 4) * z, room.clientWidth * z, room.clientHeight * z);
        solid.show({ ...last, red: 0, on: whole() });
        pen.drawImage($('.v-solid'), 0, 0);
        solid.show(was);
        grain.load(vault, page, at.mid * k, at.at * k);
        ready = true;
      } catch (e) { root.console.warn(e); } // then it only fades
    };
    later(go, 60);
  }
  function flat() {
    solid = null;
    if (!$('.v-solid')) return;
    $('.v-solid').remove();
    $('.v-shake').insertAdjacentHTML('beforeend', `<svg width="0" height="0" class="v-defs"><defs>${V.DEFS}</defs></svg>${part('v-frame', `${V.frame}<path class="v-groove" d="${V.groove}"/>`)}<div class="v-door" style="transform-origin:${((V.HINGE - LEFT) / SIDE * 100).toFixed(2)}% 50%">
      ${part('v-plate', V.face)}${V.RODS.map((t) => part('v-rod', V.rod(t))).join('')}${part('v-pivots', V.guides + V.arm + V.pivots)}${part('v-wheel', V.wheel)}</div>${part('v-hinges', V.hinges)}`);
  }
  /** The line under the door, and its button: 'ask' for the finger again, 'pin' for the phone's PIN, or none. */
  const say = (text, button) => {
    const b = $('.v-say button');
    $('.v-say p').textContent = text || ''; b.hidden = !button; pin = button === 'pin';
    b.textContent = T(pin ? 'Use screen lock' : 'Unlock'); b.classList.toggle('lit', !pin);
  };
  const silk = () => { if (root.Light) root.Light.place(); }; // the page's rests while the door is shut (js/light.js)
  function calm() {
    cancelAnimationFrame(going); going = 0;
    for (const a of el.getAnimations({ subtree: true })) a.cancel();
    el.classList.remove('bad', 'opening');
    if (solid) solid.show({ turn: 0, swing: 0, back: 0, red: 0, near: 0, on: null });
    el.classList.remove('entering'); $('.v-grain').hidden = true; $('.v-wall').style.transform = '';
  }
  function ask() { calm(); say(''); try { app().lockAsk(); } catch (e) { closed(); } }

  /** Moves the solid door for so many ms: `pose` gives it at each moment. */
  function run(ms, pose) { // none: it moves no more
    const from = root.performance.now();
    const step = (now) => {
      const t = Math.max(0, now - from);
      const next = pose(Math.min(t, ms));
      if (solid && next) solid.show(next);
      if (next && next.near) $('.v-wall').style.transform = `scale(${zoom(next.near)})`;
      going = t < ms ? requestAnimationFrame(step) : 0;
    };
    going = requestAnimationFrame(step);
  }
  const span = (t, from, ms) => Math.max(0, Math.min(1, (t - from) / ms));
  const ease = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2); // slow, quick, slow: a heavy thing
  const soft = (x) => x * x * (3 - 2 * x);

  /** Shuts the door over the app; `now` asks for the finger as well. */
  function show(now) {
    draw();
    if (opening) opening.stop(true);
    locked = true;
    el.hidden = false;
    const was = roomed;
    fit(); calm(); say('');
    if (was === roomed) prepare(); // the page may be another by now
    document.documentElement.classList.add('locked'); // nothing behind it can be seen, tapped or read out
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    silk();
    if (now !== false) ask();
    return true;
  }

  const SPIN = 400, SWING = 190, GOES = 230, IN = 640, END = 1320; // ms: the wheel; when the door begins, with the app's silk behind it, and when the eye starts in; when it falls to grain; all of it
  const TURN = 360, WIDE = 106, BACK = 18, NEAR = 400; // degrees the wheel turns and the door swings, wide open; how far the rods draw back, and the eye goes in before the grain (units)
  /** The door so many ms into its opening. */
  const pose = (t) => ({ turn: -ease(span(t, 0, SPIN)) * TURN * Math.PI / 180, back: soft(span(t, 70, 220)) * BACK, swing: soft(span(t, SWING, 440)) * WIDE * Math.PI / 180, near: NEAR * Math.pow(span(t, GOES, IN - GOES), 1.8) });
  const zoom = (near) => root.Door.FAR / (root.Door.FAR - near); // how much larger the wall is then
  function opened() {
    if (!locked || opening) return;
    calm(); say('');
    const moves = [], timers = [];
    const move = (at, frames, from, ms, easing) => { if (at) moves.push(at.animate(frames, { duration: ms, delay: from, easing, fill: 'both' })); };
    const page = document.documentElement.classList;
    const falls = !!solid && ready; // to grain; else it fades
    const light = () => { if (page.contains('locked')) { page.toggle('unseen', falls || !!behind); page.remove('locked'); silk(); } }; // the app shows through the doorway: only its silk, while its first page has yet to come in
    const reveal = () => { light(); page.remove('unseen'); if (behind) { const f = behind; behind = null; if (!falls) f(); } silk(); }; // the grain has already made the page, whole
    const end = (shut) => { // `shut`: it locks again at once
      if (!opening) return;
      if (falls) document.querySelectorAll('.page-shade i:not(:last-child)').forEach((i) => i.animate([{ opacity: 0 }, {}], 260)); // the page melting under the clock isn't in the grain's picture: it comes softly
      opening = null; locked = false;
      timers.forEach(clearTimeout);
      reveal();
      el.hidden = true;
      moves.forEach((m) => m.cancel());
      calm();
      silk();
      if (falls && hollow && shut !== true) filling.fill();
    };
    opening = { stop: end };
    el.classList.add('opening');
    if (still()) {
      reveal();
      move(el, [{ opacity: 1 }, { opacity: 0 }], 0, 200, 'linear');
      timers.push(setTimeout(end, 210));
      return;
    }
    if (solid) {
      el.classList.add('entering'); // the door has the whole screen now
      const on = whole();
      run(END, (t) => {
        if (!falls || t < IN) return { ...pose(t), on };
        if ($('.v-grain').hidden) $('.v-grain').hidden = false;
        grain.show(span(t, IN, END - IN));
        return null;
      });
    } else {
      move($('.v-wheel'), [{ transform: 'rotate(0deg)' }, { transform: `rotate(${TURN}deg)` }], 0, SPIN, 'cubic-bezier(0.45, 0, 0.2, 1)');
      el.querySelectorAll('.v-rod').forEach((r, i) => {
        const a = V.RODS[i] * Math.PI / 180, far = -BACK / SIDE * 100;
        move(r, [{ transform: 'none' }, { transform: `translate(${(far * Math.cos(a)).toFixed(2)}%, ${(far * Math.sin(a)).toFixed(2)}%)` }], 70, 220, 'cubic-bezier(0.4, 0, 0.2, 1)');
      });
      move($('.v-door'), [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(-${WIDE}deg)` }], SWING, 440, 'ease-in-out');
    }
    move($('.v-dark'), [{ opacity: 1 }, { opacity: 0 }], SWING + 40, 200, 'linear');
    move($('.v-cast'), [{ opacity: 1 }, { opacity: 0 }], SWING, 200, 'linear');
    if (!solid) move($('.v-room'), [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }], GOES, IN - GOES + 260, 'ease-in');
    if (!falls) move(el, [{ opacity: 1 }, { opacity: 0 }], IN - 60, 320, 'ease-in-out');
    try { app().feel('switch'); } catch (e) { /* an older app */ }
    timers.push(setTimeout(light, SWING));
    if (falls) timers.push(setTimeout(end, END)); else timers.push(setTimeout(reveal, IN - 60), setTimeout(end, IN + 280));
  }

  /** A finger the phone doesn't know. The sheet stays, so the next try is the finger again. */
  function wrong(text) {
    if (!locked || opening) return;
    calm();
    void el.offsetWidth; // so a second wrong finger lights it from the start again
    el.classList.add('bad');
    say(text || T('Not recognized. Try again.'), pin && 'pin');
    if (still()) { if (solid) solid.show({ red: 1 }); return; }
    $('.v-shake').animate([0, -9, 8, -6, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 460, easing: 'ease-out' });
    if (solid) {
      // it tries to turn, the rods stop it; the red comes on, falters and stays
      run(640, (t) => ({ turn: -.34 * Math.sin(span(t, 0, 460) * Math.PI * 3) * (1 - span(t, 0, 460)), back: 5 * Math.abs(Math.sin(span(t, 0, 460) * Math.PI * 3)) * (1 - span(t, 0, 460)),
        red: t < 110 ? t / 110 : 1 - .65 * Math.sin(span(t, 110, 300) * Math.PI) }));
    } else $('.v-wheel').animate([0, 17, -5, 8, 0].map((r) => ({ transform: `rotate(${r}deg)` })), { duration: 460, easing: 'ease-out' });
  }

  /** It listens for the finger. */
  function finger() { if (locked && !opening) { calm(); say(T('Touch the fingerprint sensor.'), 'pin'); } }

  /** Not asking any more, and the app is still locked. */
  function closed(text, button = 'ask') {
    if (!locked || opening) return;
    calm();
    if (text) { el.classList.add('bad'); if (solid) solid.show({ red: 1 }); }
    say(text || T('Bóveda is locked.'), button);
  }

  // a tap while it opens goes straight in
  el.addEventListener('pointerdown', () => { if (opening) opening.stop(); });

  root.Lock = { show, opened, finger, wrong, closed, pin: (text) => closed(text, 'pin'), get locked() { return locked; },
    /** Runs `fn` as the door opens, or at once when there is no lock: the first page comes in then, not unseen; but if grain gathers into it, it is there already, and `fn` isn't run: then,
     *  each time it opens, the grain leaves out what `parts.without()` hides (CSS), and `parts.fill()` brings that in as the grain comes to rest. */
    whenOpen(fn, parts) { filling = parts || null; if (locked) behind = fn; else fn(); } };
  try { if (app() && app().locked && app().locked()) show(); } catch (e) { /* an older app: no lock */ }
})(window);
