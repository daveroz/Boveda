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
   * A figure changes as a car's speed does: in each place the old digit leaves upwards while the new one comes up from
   * below, both soft at the edges, quick at first and slow to settle, the last place a moment ahead of the first. A
   * digit that stays the same stays still; an amount that falls rolls the other way. The figure itself is on the page
   * all along (unseen until its digits have settled), so nothing around it moves and it is read aloud whole.
   */
  const TURN = 'cubic-bezier(.22,.75,.2,1)', AHEAD = 26; // ms each place starts after the one to its right
  const digit = (c) => c >= '0' && c <= '9';
  /** The digits a place passes, first to last: from `a` to `b`, up or down; from an empty place, the last few before `b`. */
  function passed(a, b, up, turns) {
    if (!digit(b)) return [a, b];
    const d = up ? 1 : 9, cells = [b], n = digit(a) ? ((b - a) * d + 100) % 10 : turns;
    for (let i = 1; i < n; i++) cells.unshift(String((+cells[0] + 10 - d) % 10));
    return [a, ...cells];
  }
  /** Where each character of an element's text stands, from the left of `box`, in px. */
  function places(text, box) {
    const r = document.createRange(), out = [], left = box.getBoundingClientRect(), k = box.offsetWidth / left.width || 1;
    for (let i = 0; i < text.length; i++) { r.setStart(text, i); r.setEnd(text, i + 1); const q = r.getBoundingClientRect(); out.push({ x: (q.left - left.left) * k, w: q.width * k }); }
    return out;
  }
  /** Rolls an element's text to `to` from `was`, what it showed (nothing: it comes in from empty), done `duration` after `delay`. */
  function digits(el, to, was, delay, duration, up) {
    if (!el) return;
    el.rolls = null; el.textContent = to;
    if (still() || !el.animate || was === to || !el.offsetParent) return;
    const box = document.createElement('span'), said = document.createElement('span'), reels = document.createElement('span');
    box.className = 'rolls'; said.className = 'said'; reels.className = 'reels'; reels.setAttribute('aria-hidden', 'true');
    box.append(said, reels); el.replaceChildren(box);
    let old = null;
    if (was) { said.textContent = was; old = places(said.firstChild, box); }
    said.textContent = to;
    const now = places(said.firstChild, box), n = to.length, m = was ? was.length : 0, tall = box.offsetHeight, late = Math.min(AHEAD, 160 / Math.max(n, m)), ends = [];
    // both texts from their last place back, so ones stand over ones; what the old one had more of leaves
    for (let k = 0; k < Math.max(n, m); k++) {
      const i = n - 1 - k, j = m - 1 - k, a = j >= 0 ? was[j] : '', b = i >= 0 ? to[i] : '', at = i >= 0 ? now[i] : old[j];
      const reel = document.createElement('span'), strip = document.createElement('span'), wait = (delay || 0) + k * late, last = Math.max(200, (duration || 600) - k * late);
      const cells = a === b ? [b] : passed(a, b, up !== false, Math.min(4, Math.max(2, 5 - k)));
      if (up === false) cells.reverse();
      reel.style.cssText = `left:${at.x}px;width:${at.w}px`;
      for (const c of cells) { const s = document.createElement('i'); s.textContent = c; strip.append(s); }
      reel.append(strip); reels.append(reel);
      const top = 'translateY(0)', end = `translateY(${-(cells.length - 1) * tall}px)`, o = { duration: last, delay: wait, easing: TURN, fill: 'both' };
      if (cells.length > 1) ends.push(run(strip, [{ transform: up === false ? end : top }, { transform: up === false ? top : end }], o));
      // the amount grew or lost a place, so the others stand elsewhere now
      if (i >= 0 && j >= 0 && Math.abs(old[j].x - now[i].x) > 0.5) ends.push(run(reel, [{ transform: `translateX(${old[j].x - now[i].x}px)` }, { transform: 'none' }], o));
    }
    if (!ends.length) { el.textContent = to; return; }
    // until its digits have settled, a redraw that says the same leaves it alone (js/morph.js)
    el.rolls = to;
    Promise.all(ends.map((a) => a.finished)).then(() => { if (box.parentNode === el) { el.rolls = null; el.textContent = to; } }, () => {});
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
  /** A page rises from the bottom as it fades in, its blocks following one after another. */
  function pageIn(page) {
    if (!page) return;
    // on a page with a picture behind its head (.stage), the picture stays where it is and what stands on it rises
    const stage = page.querySelector(':scope > .stage'), up = { opacity: 0, transform: 'translateY(28px)' };
    play(page, stage ? [{ opacity: 0 }, { opacity: 1 }] : [up, { opacity: 1, transform: 'none' }], { duration: 520 });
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
