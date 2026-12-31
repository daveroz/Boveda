/*
 * The planner's motion, after the car's lights: bars lighting up and columns growing, lines drawing themselves,
 * figures rolling digit by digit, pages rising from the bottom, a light opening along the top and gliding along the tab bar, a
 * light running once round a round button; and beside the lights, a screen putting itself
 * together one piece at a time (see "a screen assembling itself"). All of it with the Web Animations API, so the page's redraws (js/morph.js rewrites
 * attributes) never cut an animation short, and every animation ends where the page already is: nothing is left
 * applied afterwards. With "reduce motion" on, nothing moves and numbers show straight away.
 */
(function (root) {
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  // an ease-out (quadratic) whose end isn't drawn out: what moves with it looks still only in its last few frames, so
  // a chart and a figure that end together are seen to end together, when they should
  const LAND = 'cubic-bezier(.5,1,.89,1)';
  const still = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /*
   * The clock. Motion that answers a tap counts its delays from the tap itself (`at`; the app gives the moment the
   * finger touched), so the time the page takes to redraw, longer on a slow phone, comes out of the motion instead of
   * being added to it: a start-up still ends when it should. Without a tap, motion starts with the first frame it is
   * drawn in.
   */
  let zero = null, held = null;
  /** Runs `fn`, timing all the motion it starts from the moment `t` (performance.now()'s clock, as an event's timeStamp). */
  function at(t, fn) {
    const before = zero;
    zero = isFinite(t) && t > 0 && t <= performance.now() ? t : null;
    try { fn(); } finally { zero = before; }
  }
  /*
   * Held motion, for what is still below the fold: what `fn` starts waits at its first frame (a figure still empty, a
   * line not drawn yet) until the returned function is called, and then plays from that moment, its delays and all.
   */
  function hold(fn) {
    const before = held, mine = [];
    held = mine;
    try { fn(); } finally { held = before; }
    return () => mine.forEach((go) => go());
  }
  function run(el, frames, o) {
    const a = el.animate(frames, o);
    if (held) { a.pause(); held.push(() => a.playState === 'paused' && a.play()); } // one cancelled meanwhile stays so
    else if (zero != null && root.document && document.timeline) a.startTime = zero; // the same clock as performance.now()
    return a;
  }

  /** Plays keyframes on an element after cancelling what it was playing; holds the first frame through any delay. */
  function play(el, frames, o) {
    if (!el || !el.animate || still()) return null;
    for (const a of el.getAnimations ? el.getAnimations() : []) if (!o || !o.pseudoElement || a.effect && a.effect.pseudoElement === o.pseudoElement) a.cancel();
    return run(el, frames, Object.assign({ easing: EASE, fill: 'backwards' }, o));
  }

  // ---------------------------------------------------------------- numbers that roll
  /*
   * A figure changes as a car's speed does: in each place the old digit leaves upwards and the ones before the new one
   * switch by, all soft at the edges, quick at first and slow to settle, the last place a moment ahead of the first. A
   * digit that stays the same stays still; an amount that falls rolls the other way. Those that only pass are dim, so
   * that no amount is ever read that isn't one. The figure itself is on the page all along (unseen until its digits have
   * settled): nothing around it moves, it is read aloud whole, and each digit is drawn on the very spot it will have.
   */
  const AHEAD = 26; // ms each place starts after the one to its right
  const turn = (t) => 1 - Math.pow(1 - t, 3.5);
  const digit = (c) => c >= '0' && c <= '9';
  /** The digits a place passes on its way from `a` to `b`, up or down: at most `most`, the last ones before `b`. */
  function passed(a, b, down, most) {
    if (!digit(b)) return [];
    const back = down ? 1 : 9, between = digit(a) ? ((down ? a - b : b - a) + 10) % 10 - 1 : most; // from an empty place, as many as it may
    return Array.from({ length: Math.min(most, between) }, (_, i) => String((+b + back * (i + 1)) % 10)).reverse();
  }
  const rolls = new Set();
  /** Where each character of a text stands, in px across the window. */
  function places(text) {
    const r = document.createRange(), out = [];
    for (let i = 0; i < text.length; i++) { r.setStart(text, i); r.setEnd(text, i + 1); const q = r.getBoundingClientRect(); out.push({ x: q.left, w: q.width }); }
    return out;
  }
  /** Puts each place where the figure has it; again if its width changes, as when its typeface comes after the roll began. */
  function place(c) {
    const text = c.said.firstChild, wide = c.said.getBoundingClientRect().width;
    if (c.wide === wide) return;
    c.wide = wide;
    let old = [];
    if (c.was) { text.data = c.was; old = places(text); text.data = c.to; }
    const now = places(text), left = c.box.getBoundingClientRect().left;
    for (const s of c.strips) {
      const at = now[s.i] || old[s.j];
      s.reel.style.left = `${at.x - left}px`; s.reel.style.width = `${at.w}px`;
      s.dx = now[s.i] && old[s.j] ? old[s.j].x - at.x : 0; // the amount grew or lost a place, so the others stand elsewhere now
    }
  }
  /** Rolls an element's text to `to` from `was`, what it showed (nothing: it comes in from empty), done `duration` after `delay`. */
  function digits(el, to, was, delay, duration, up) {
    if (!el) return;
    for (const c of rolls) if (c.el === el) rolls.delete(c);
    el.rolls = null; el.textContent = to;
    if (still() || was === to || !el.offsetParent) return;
    const make = (cls) => { const e = document.createElement('span'); if (cls) e.className = cls; return e; };
    const box = make('rolls'), said = make('said'), reels = make('reels'), n = to.length, m = was ? was.length : 0;
    said.textContent = to; reels.setAttribute('aria-hidden', 'true');
    box.append(said, reels); el.replaceChildren(box);
    const c = { el, to, was, box, said, strips: [], down: up === false, from: held ? null : zero, delay: delay || 0, t0: null, dur: duration || 600, late: Math.min(AHEAD, 160 / Math.max(n, m)) };
    // both texts from their last place back, so ones stand over ones; what the old one had more of leaves
    for (let k = 0; k < Math.max(n, m); k++) {
      const s = { k, i: n - 1 - k, j: m - 1 - k, reel: make(), strip: make(), dx: 0 }, a = s.j >= 0 ? was[s.j] : '', b = s.i >= 0 ? to[s.i] : '';
      s.moves = a !== b;
      const by = s.moves ? passed(a, b, c.down, Math.max(2, 4 - k)) : [], cells = s.moves ? [a, ...by, b] : [b];
      s.steps = cells.length - 1;
      cells.forEach((ch, x) => { const d = document.createElement('i'); d.textContent = ch; if (x && x < s.steps) d.className = 'by'; s.strip[c.down ? 'prepend' : 'append'](d); });
      s.reel.append(s.strip); reels.append(s.reel); c.strips.push(s);
    }
    place(c); show(c, 0);
    el.rolls = to; // until its digits have settled, a redraw that says the same leaves it alone (js/morph.js)
    if (held) held.push(() => { if (box.parentNode === el) { rolls.add(c); tick(); } }); else { rolls.add(c); tick(); }
  }
  /** The digits `ms` into the roll; whether they have all settled. */
  function show(c, ms) {
    let done = true;
    for (const s of c.strips) {
      const t = Math.max(0, Math.min(1, (ms - s.k * c.late) / Math.max(200, c.dur - s.k * c.late))), k = turn(t);
      if (t < 1) done = false;
      if (s.moves) s.strip.style.transform = `translateY(${-100 * s.steps * (c.down ? 1 - k : k)}%)`;
      if (s.dx) s.reel.style.transform = `translateX(${s.dx * (1 - k)}px)`;
    }
    return done;
  }
  let ticking = false;
  function tick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function frame(now) {
      for (const c of rolls) {
        if (c.box.parentNode !== c.el || !c.el.isConnected) { rolls.delete(c); continue; }
        if (c.settled) { rolls.delete(c); c.el.rolls = null; c.el.textContent = c.to; continue; } // its last frame has been seen
        if (c.t0 == null) c.t0 = (c.from != null ? c.from : now) + c.delay;
        place(c);
        c.settled = show(c, now - c.t0);
      }
      if (rolls.size) requestAnimationFrame(frame); else ticking = false;
    });
  }
  /** Rolls an element to its amount (data-n) from `was`, the amount it showed, or in from empty. */
  function countUp(el, format, delay, duration, was) {
    if (!el) return;
    const to = +el.dataset.n, had = was != null && isFinite(was);
    digits(el, format(to), had ? format(+was) : '', delay, duration, !had || Math.abs(to) >= Math.abs(was));
  }

  // ---------------------------------------------------------------- the summary's chart
  /*
   * Its figure rolls in, its bar lights up left to right and its category rows fill, one after another. Each starts
   * when its own `CHART` time comes, and all of them land together at SETTLED after the tap: the figure's last digit,
   * every part of the bar and every row, whatever their number, so the whole chart is seen to settle at once. The
   * plan's driver display settles at the same moment, so the two pages' start-ups last as long as each other.
   */
  const SETTLED = 1200;
  const CHART = { count: 225, bar: 315, barStep: 70, rows: 390, rowStep: 60 };
  const until = (start, step) => (i) => SETTLED - start - i * step; // the duration that ends piece i at SETTLED
  function chart(root, format) {
    if (!root) return;
    countUp(root.querySelector('.sum-fig .total'), format, CHART.count, SETTLED - CHART.count);
    ignite(root.querySelectorAll('.bar span'), CHART.bar, CHART.barStep, until(CHART.bar, CHART.barStep));
    ignite(root.querySelectorAll('.band-track span'), CHART.rows, CHART.rowStep, until(CHART.rows, CHART.rowStep));
  }

  // ---------------------------------------------------------------- pages
  /** Blocks rise into place one after another. */
  function rise(els, delay) {
    Array.from(els || []).forEach((el, i) => play(el, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 560, delay: (delay || 0) + i * 45 }));
  }
  /** A page rises from the bottom as it fades in, its blocks following one after another. `there`: its picture shows already (js/lock.js), and only what stands on it comes. */
  function pageIn(page, there) {
    if (!page) return;
    // on a page with a picture behind its head (.stage), the picture stays where it is and what stands on it rises
    const stage = page.querySelector(':scope > .stage'), up = { opacity: 0, transform: 'translateY(28px)' };
    if (!(stage && there)) play(page, stage ? [{ opacity: 0 }, { opacity: 1 }] : [up, { opacity: 1, transform: 'none' }], { duration: 520 });
    rise(Array.from(page.children).flatMap((el) => (el === stage || el.classList.contains('below') ? Array.from(el.children).filter((c) => !c.classList.contains('scene')) : [el])).slice(0, 12), 0);
  }
  /** The light opening along the top from the chosen tab (`origin`, a fraction of the width), and gliding along the
   *  tab bar from the last one. */
  function navigate(sweep, glide, from, to, count, origin) {
    if (sweep) {
      sweep.style.transformOrigin = `${(origin == null ? (to + 0.5) / count : origin) * 100}% 50%`;
      play(sweep, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.6 }, { transform: 'scaleX(1)', opacity: 0 }], { duration: 720 });
    }
    if (glide) {
      play(glide, [{ transform: `translateX(${from * 100}%)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translateX(${to * 100}%)`, opacity: 1, offset: 0.7 },
        { transform: `translateX(${to * 100}%)`, opacity: 0 }], { duration: 900, easing: 'ease' });
    }
  }

  // ---------------------------------------------------------------- controls
  /** A round button dips, and a light runs once round its ring. */
  function ring(btn) {
    if (!btn) return;
    play(btn, [{ transform: 'scale(.88)' }, { transform: 'scale(1)' }], { duration: 300 });
    play(btn, [{ opacity: 1, transform: 'rotate(-90deg)' }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: 'rotate(270deg)' }],
      { duration: 760, easing: 'ease-out', pseudoElement: '::after' });
  }

  // ---------------------------------------------------------------- charts
  // a duration in ms, or for each bar its own: (i) => ms
  const lasting = (duration, i, ms) => typeof duration === 'function' ? duration(i) : duration || ms;
  /** How every chart starts, in its own colours all along: it is whole a little past halfway, and rests. */
  const open = (from, whole) => [from, { ...whole, offset: 0.55 }, whole];
  /** Bars open one after another, left to right. */
  function ignite(spans, delay, step, duration) {
    Array.from(spans).forEach((s, i) => play(s, open({ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }),
      { duration: lasting(duration, i, 760), easing: LAND, delay: (delay || 0) + i * (step == null ? 110 : step) }));
  }
  /** Bars fill from the left. */
  function fill(spans, delay, step, duration) {
    Array.from(spans).forEach((s, i) => play(s, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: lasting(duration, i, 820), easing: LAND, delay: (delay || 0) + i * (step == null ? 90 : step) }));
  }

  /*
   * A line chart draws itself from the left: its marks (a `.sweep` group, and the light under it beside the drawing, whose box spans the part
   * drawn) are uncovered left to right; each dot on them (`data-at`, how far along the sweep it sits, 0 to 1) pops in as the line reaches
   * it.
   */
  const POP = 200;
  function pop(el, delay) {
    play(el, [{ opacity: 0, transform: 'scale(0.2)' }, { opacity: 1, transform: 'scale(1.35)', offset: 0.6 }, { opacity: 1, transform: 'scale(1)' }],
      { duration: POP, easing: 'ease-out', delay: delay || 0 });
  }
  /** A dot that was just somewhere else: in sight at once, it only settles, so dragging along a chart never makes it blink. */
  function settle(el) { play(el, [{ transform: 'scale(0.7)' }, { transform: 'scale(1)' }], { duration: POP, easing: LAND }); }
  function draw(svg, delay, end) {
    if (!svg) return;
    const dur = Math.max(1, end - delay), WHOLE = 0.75;
    svg.parentNode.querySelectorAll('.sweep').forEach((el) => play(el, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)', offset: WHOLE }, { clipPath: 'inset(0 0 0 0)' }], { duration: dur, easing: LAND, delay }));
    // LAND is close to 1 - (1 - t)², so the line is a fraction p along at t = 1 - √(1 - p WHOLE)
    svg.querySelectorAll('[data-at]').forEach((el) => pop(el, delay + dur * (1 - Math.sqrt(1 - WHOLE * Math.max(0, Math.min(1, +el.dataset.at))))));
  }

  /** Columns grow from the bottom. */
  function grow(els, delay, step, duration) {
    Array.from(els).forEach((s, i) => play(s, open({ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }), { duration: lasting(duration, i, 820), easing: LAND, delay: (delay || 0) + i * (step == null ? 30 : step) }));
  }

  // ---------------------------------------------------------------- a screen assembling itself
  /*
   * The second language, beside the lights: a screen puts itself together top to bottom, one piece at a time. A title
   * wipes in behind a soft edge, brightening as it goes; small type lights up before its figure; a big figure rolls in; the rows, tiles and cells of a list arrive one after another; a filled button grows out from its
   * centre. These move other elements than the lights do, so neither cuts the other short, and like them they end where the page already is.
   */
  const many = (x) => (!x ? [] : x.nodeType ? [x] : Array.from(x));
  const SOFT = 'linear-gradient(90deg, #000 40%, rgb(0 0 0 / 0) 60%)';
  const MASK = root.CSS && CSS.supports && CSS.supports('mask-image', SOFT) ? 'mask' : 'webkitMask';
  /** A title wipes in from the left behind a soft edge, from dim to its own colour. */
  function wipe(el, delay, duration) {
    const at = (pos, o) => ({ [MASK + 'Image']: SOFT, [MASK + 'Size']: '250% 100%', [MASK + 'Position']: pos, [MASK + 'Repeat']: 'no-repeat', opacity: o });
    many(el).forEach((t) => play(t, [at('100% 0', 0.3), at('0% 0', 1)], { duration: duration || 620, easing: LAND, delay: delay || 0 }));
  }
  /** Small type lights up one after another: from nothing, through dim, to its own colour. */
  function light(els, delay, step) {
    many(els).forEach((el, i) => play(el, [{ opacity: 0 }, { opacity: 0.4, offset: 0.4 }, { opacity: 1 }],
      { duration: 380, easing: 'linear', delay: (delay || 0) + i * (step == null ? 60 : step) }));
  }
  /** A figure comes into focus: blurred and dim, then sharp. */
  function focus(els, delay, duration) {
    many(els).forEach((el) => play(el, [{ filter: 'blur(6px)', opacity: 0.25 }, { filter: 'blur(0px)', opacity: 1 }], { duration: duration || 520, easing: LAND, delay: delay || 0 }));
  }
  /** The pieces of a list arrive one after another, each rising a little as it fades in (`duration` as fill's). */
  function cascade(els, delay, step, duration) {
    many(els).forEach((el, i) => play(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: lasting(duration, i, 420), easing: LAND, delay: (delay || 0) + i * (step == null ? 50 : step) }));
  }
  /** A button grows out from its centre: a dot first (a round button) or a hairline (`radius` given, a square one). */
  function spread(el, delay, duration, radius) {
    if (!el) return;
    const round = radius == null, h = el.offsetHeight, r = round ? h / 2 : radius, side = round ? `calc(50% - ${h / 2}px)` : '50%';
    play(el, [{ clipPath: `inset(0 ${side} 0 ${side} round ${r}px)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { clipPath: `inset(0 0 0 0 round ${r}px)`, opacity: 1 }],
      { duration: duration || 480, easing: LAND, delay: delay || 0 });
  }

  root.Motion = { at, hold, chart, countUp, pageIn, rise, navigate, ring, digits, ignite, fill, grow, draw, pop, settle, still, SETTLED,
    wipe, light, focus, cascade, spread };
})(typeof window !== 'undefined' ? window : globalThis);
