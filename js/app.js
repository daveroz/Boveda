/*
 * Bóveda: the Finance Book workbook as a phone app, in Nova 2 (black and steps of grey, square edges, round icon
 * buttons, the car's lights in its motion). Four pages, drawn from the state on every change and patched into place
 * (js/morph.js); motion in js/motion.js.
 *
 *   Planner   one planner a year, as many years as you like: the year in twelve columns, how much of the chosen month's
 *             income is assigned and what is left over; then income, expenses, savings and debt one at a time, each
 *             line an amount a month, so much a week, or the same as another line
 *   Spending  the pay period running now: each tracked expense's budget, what has gone and what is left; the next
 *             one too, for a payday that comes early, and the ones before it
 *   Balance   what you have, what is set aside, what is free; savings pots and their year-end estimates; funds;
 *             the salary over the years
 *   Settings  Google Drive backups (in the Android app), backup files, payday
 */
(function () {
  const M = MonthModel, S = MonthStore, I = MonthI18n, T = I.T, MO = Motion;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const A = () => window.MonthAndroid || null;

  // ---------------------------------------------------------------- formatting
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  /** A whole amount, Nova's digits: 16,500,000; a minus sign when below zero. */
  const money = (v) => (isFinite(v) ? (Math.round(v) < 0 ? '−' : '') + nf0.format(Math.abs(Math.round(v)) || 0) : '--');
  const pct = (share) => (share == null || !isFinite(share) ? '–' : share > 0 && share < 0.005 ? '<1%' : Math.round(share * 100) + '%');
  /** An amount that rolls in digit by digit as its page, section or dialog comes in (countIn), its value in data-n. */
  const num = (v) => (isFinite(v) ? `<span class="num" data-n="${Math.round(v)}">${money(v)}</span>` : money(v));
  const loc = () => (I.lang === 'es' ? 'es-CO' : 'en-GB');
  const monthName = (m, style) => new Date(2000, m, 1).toLocaleDateString(I.lang === 'es' ? 'es-CO' : 'en-US', { month: style || 'short' }).replace('.', '');
  const dayMonth = (d) => d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }).replace('.', '');
  const longDate = (d) => d.toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  const range = (p) => `${dayMonth(p.start)} – ${dayMonth(p.end)}`;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromIso = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  function group(raw) {
    const s = String(raw).replace(/[^0-9.]/g, '');
    const dot = s.indexOf('.');
    const int = (dot < 0 ? s : s.slice(0, dot)).replace(/^0+(?=\d)/, '');
    const dec = dot < 0 ? null : s.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec == null ? '' : '.' + dec);
  }
  const shown = (v) => (v == null || v === '' || !isFinite(v) ? '' : (v < 0 ? '-' : '') + group(String(Math.round(Math.abs(v) * 100) / 100)));
  const parse = (s) => { const t = String(s).replace(/,/g, '').trim(); if (!t || t === '.') return null; const n = Number(t); return isFinite(n) ? n : null; };
  /** A formula as it reads: 480000 + 95000 × 1.19. */
  const pretty = (f) => String(f).replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/([^eE(,\s])([+-])/g, '$1 $2 ').replace(/\s+/g, ' ').trim();
  function ago(ts) {
    if (!ts) return T('never');
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return T('just now');
    if (s < 3600) return T('{n} min ago', { n: Math.floor(s / 60) });
    if (s < 86400) return T('{n} h ago', { n: Math.floor(s / 3600) });
    return new Date(ts).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  }
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  // ---------------------------------------------------------------- small parts
  const icon = (name, o) => {
    o = o || {};
    return `<span class="icon ${o.cls || ''}">${NovaIcons.svg(name, { weight: o.w, on: o.on })}</span>`;
  };
  /**
   * The switch, after the car's mode selector: options [{val, label}], the chosen one on a lighter piece that slides to the
   * next choice (css/app.css). Its key is what it sets, so a redraw moves its own piece and never another switch's.
   */
  function seg(options, current, attrs, cls) {
    const at = Math.max(0, options.findIndex((o) => String(o.val) === String(current)));
    return `<div class="seg ${cls || ''}" role="group" data-key="seg-${esc((/data-act="([^"]*)"/.exec(attrs) || [])[1] || '')}" style="--n:${options.length};--k:${at}"><span class="thumb" aria-hidden="true"></span>` +
      options.map((o, i) => `<button type="button" ${attrs} data-val="${esc(o.val)}" aria-pressed="${i === at}">${o.label}</button>`).join('') + '</div>';
  }
  /** On or off: a row to tap, its switch at the end. A choice between two things is a seg, never this. */
  const flip = (name, on, attrs) => `<div class="card inset"><button type="button" class="row" role="switch" aria-checked="${!!on}" ${attrs} data-val="${on ? 'no' : 'yes'}"><span class="words"><span class="name">${name}</span></span><span class="flip" aria-hidden="true"><i></i></span></button></div>`;
  const roundBtn = (attrs, ic, label, off) => `<button class="btn round" ${attrs} aria-label="${esc(label)}"${off ? ' disabled' : ''}>${icon(ic)}</button>`;
  /** An amount to type: a number, or a sum (shown worked out under it). No currency beside it: every amount is pesos. */
  function moneyWell(attrs, value, formula, placeholder) {
    const f = formula && M.isFormula(formula) ? formula : null;
    const v = f ? M.calc(f) : value;
    return `<label class="well money"><input inputmode="decimal" autocomplete="off" data-money ${attrs} value="${esc(f || shown(value))}" placeholder="${esc(placeholder == null ? '0' : placeholder)}"${f && !isFinite(v) ? ' class="bad"' : ''}></label>` +
      (f ? `<span class="calc${isFinite(v) ? '' : ' bad'}">${isFinite(v) ? `= ${money(v)} · ${esc(pretty(f))}` : T("That sum doesn't add up")}</span>` : '');
  }
  const textWell = (attrs, value, placeholder) => `<input class="well text" autocomplete="off" ${attrs} value="${esc(value)}" placeholder="${esc(placeholder || '')}">`;
  const field = (label, inner) => `<div class="field"><span class="lbl">${label}</span>${inner}</div>`;
  const closeBtn = (label) => `<button class="btn lit" data-act="close">${label || T('Done')}</button>`;
  /**
   * Take an amount away, or add it: an amount to type with − and + beside it, then what changed and an undo. `on` is
   * the attributes naming the record (data-bind, data-act and the undo all carry them), `name` the binding and the act.
   */
  function byRow(label, name, on, d, minus, plus) {
    const off = !(d.by > 0);
    return `<div class="field" style="margin-top:12px"><span class="lbl">${label}</span><div class="field-row">
        <div class="field" style="margin-top:0">${moneyWell(`data-bind="${name}" ${on}`, d.by, null, T('An amount'))}</div>
        ${roundBtn(`data-act="${name}" ${on} data-d="-1"`, 'minus', minus, off)}
        ${roundBtn(`data-act="${name}" ${on} data-d="1"`, 'plus', plus, off)}</div></div>
      ${d.byDone ? `<div class="by-done" data-key="by-done"><p>${d.byDone.text}</p><button class="btn" data-act="${name}-undo" ${on}>${T('Undo')}</button></div>` : ''}`;
  }
  const stepBtn = (key, d, min, max, label, off) => roundBtn(`data-act="step" data-key="${key}" data-d="${d}" data-min="${min}" data-max="${max}"`, d < 0 ? 'minus' : 'plus', label, off);
  const groupName = { income: 'Income', expense: 'Expenses', saving: 'Savings', debt: 'Debt' };
  const groupOne = { income: 'income', expense: 'expense', saving: 'saving', debt: 'debt' };
  const groupAdd = { income: 'Add income', expense: 'Add expense', saving: 'Add saving', debt: 'Add debt' };
  /*
   * The charts' colour families, light to dark (the scales in css/app.css, steps 300 to 600; sand from 400, as its paler steps read as ecru): a group's lines, an account
   * kind's accounts and the funds take their colours from one, a step of it each, never a colour faded. All of them show
   * on the cards' black (2.5:1 and up); the steps past them (700 to 900) would sink into it, and the near-whites (100 and
   * 200) belong to the words. Gold and copper have none here: gold is what's chosen, copper what runs short.
   */
  const FAMILY = {
    sand: ['#B5A18A', '#8D7A61', '#6F5D44'], // income
    silver: ['#BAC3CB', '#99A4AE', '#7B8792', '#515C67'], // expenses, and the money to spend from
    emerald: ['#9FD9C2', '#86C4AB', '#6AAA91', '#4A7564'], // savings
    burgundy: ['#D196A0', '#BC6F7E', '#A65063', '#7C3746'], // debt
    heather: ['#BDB3C6', '#A296AD', '#847790', '#665B72'], // funds, the long term
  };
  // each section of Balance: the family its total wears, as a group's total on the planner wears its own
  const tabFamily = { accounts: 'silver', savings: 'emerald', funds: 'heather', salary: 'sand' };
  const groupFamily = { income: 'sand', expense: 'silver', saving: 'emerald', debt: 'burgundy' };
  /**
   * n colours of a family, light to dark: its own colours, spread across it as far apart as they go; with more parts
   * than it has colours, colours in between them, evenly.
   */
  function shades(family, n) {
    const f = FAMILY[family], s = f.length;
    if (n < 2) return f.slice(0, Math.max(0, n));
    if (n <= s) return Array.from({ length: n }, (_, k) => f[Math.round((k * (s - 1)) / (n - 1))]);
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    return Array.from({ length: n }, (_, k) => {
      const t = (k * (s - 1)) / (n - 1), i = Math.min(s - 2, Math.floor(t)), u = t - i, a = rgb(f[i]), b = rgb(f[i + 1]);
      return '#' + a.map((x, j) => Math.round(x + (b[j] - x) * u).toString(16).padStart(2, '0')).join('').toUpperCase();
    });
  }

  // ---------------------------------------------------------------- state
  const ui = { tab: 'planner', month: null, dialog: null, scroll: {}, periodKey: null, hideRestore: false, balTab: 'accounts', planGroup: 'expense', salId: null };
  const settings = () => S.settings;
  const plan = () => S.active;
  const today = () => new Date();
  const nowPeriod = () => M.periodOf(today(), settings());
  const nowKey = () => { const p = nowPeriod(); return M.periodKey(p.year, p.month); };
  const nextKey = () => { const p = nowPeriod(); return M.periodKey(p.month === 11 ? p.year + 1 : p.year, (p.month + 1) % 12); };
  /** The month shown on the planner: the one chosen, or the pay period running now, or January. */
  function shownMonth(p) {
    if (ui.month != null) return ui.month;
    const n = nowPeriod();
    return n.year === p.year ? n.month : 0;
  }
  const tabs = [['planner', 'Planner', 'calendar'], ['spending', 'Spending', 'cash'], ['balance', 'Balance', 'levels'], ['settings', 'Settings', 'settings']];
  const tabOrder = tabs.map((t) => t[0]);

  // ---------------------------------------------------------------- strips (years, months, pay periods)
  /**
   * A page's own choice (its year, its pay period, its section). Up to four are a switch whose piece slides to the one
   * tapped; more are a strip that scrolls sideways, the chosen one filled (css/app.css).
   */
  function strip(key, items, cls, label) {
    if (items.length <= 4) {
      const cells = items.map((x) => `<button type="button" ${x.attrs} data-key="${esc(key)}-${esc(x.id)}" aria-pressed="${!!x.on}">${x.label}${x.now ? '<span class="now" aria-hidden="true"></span>' : ''}</button>`).join('');
      return `<nav class="seg lead ${cls || ''}" data-key="strip-${esc(key)}" aria-label="${esc(label)}" style="--n:${items.length};--k:${Math.max(0, items.findIndex((x) => x.on))}"><span class="thumb" aria-hidden="true"></span>${cells}</nav>`;
    }
    const chips = items.map((x, i) => `<button class="chip${x.on ? ' on' : ''}" ${x.attrs} data-key="${esc(key)}-${esc(x.id)}" aria-pressed="${!!x.on}"><span class="chip-name">${x.label}</span>${x.now ? '<span class="now" aria-hidden="true"></span>' : ''}</button>`).join('');
    return `<nav class="strip ${cls || ''}" data-strip="${esc(key)}" data-key="strip-${esc(key)}" aria-label="${esc(label)}">${chips}</nav>`;
  }
  /** A page's own switch and, on its line, the page's round buttons. */
  const lead = (nav, btns) => `<div class="lead-line">${nav}${btns}</div>`;
  function centreChips(smooth) {
    for (const s of $$('.strip')) {
      const on = $('.chip.on', s);
      if (!on || s.scrollWidth <= s.clientWidth) continue;
      s.scrollTo({ left: on.offsetLeft - (s.clientWidth - on.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  /** Switches whose words would wrap or not fit their cell close up (.tight). */
  function fitSwitches() {
    const over = (btn) => {
      const cs = getComputedStyle(btn), range = document.createRange();
      range.selectNodeContents(btn);
      const words = range.getBoundingClientRect(), z = btn.offsetWidth ? btn.getBoundingClientRect().width / btn.offsetWidth : 1;
      return words.width / z > btn.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 0.5 || words.height / z > parseFloat(cs.fontSize) * 1.8;
    };
    for (const sw of $$('.seg')) {
      if (!sw.offsetParent) continue; // hidden: fitted when it shows
      sw.classList.remove('tight');
      sw.classList.add('fitting'); // measured as if each were chosen (Demibold), so the size is the same whichever is
      const tight = $$('button', sw).some(over);
      sw.classList.remove('fitting');
      sw.classList.toggle('tight', tight);
    }
  }
  /** A long list in a dialog fades at its foot while there is more under it. */
  function fitLists() { for (const l of $$('#layer .scrolls')) l.classList.toggle('more', l.scrollHeight - l.clientHeight - l.scrollTop > 2); }
  document.addEventListener('scroll', (e) => { if (e.target.classList && e.target.classList.contains('scrolls')) fitLists(); }, true);

  // ---------------------------------------------------------------- the planner
  /**
   * What a line is, under its name. A saving also shows what it has put away from the year's first month up to the
   * chosen one, that month included ("1,400,000 saved by April"), counting up with the page: after what it is
   * ("Every month", "Same as …"), or in place of "Changes by month".
   */
  function lineDetail(p, l, c, m) {
    const vals = c.values[l.id], total = vals.reduce((a, b) => a + b, 0);
    const sofar = vals.slice(0, m + 1).reduce((a, b) => a + b, 0);
    const year = l.group === 'saving' && total ? `<span class="nw">${T('{v} saved by {m}', { v: num(sofar), m: esc(monthName(m, 'long')) })}</span>` : '';
    const withYear = (what) => (year ? `${what}\u00A0· ${year}` : what); // no line starts with the dot; the sum stays whole
    if (l.kind === 'weekly') {
      const w = c.weeks[m];
      return withYear(`${T('Weekly')} · ${l.times} × ${money(l.price)} × ${I.n(w, 'week')}${l.round ? T(', rounded up') : ''}`);
    }
    if (l.kind === 'link') {
      const src = p.lines.find((x) => x.id === l.link);
      return withYear(T('Same as {line}', { line: esc(src ? src.name : '?') }) + (src ? ` (${T(groupOne[src.group])})` : ''));
    }
    const same = vals.every((x) => x === vals[0]);
    const cycle = l.group === 'expense' && M.billEvery(l) > 1 ? ' · ' + T('paid every {n} months', { n: M.billEvery(l) }) : '';
    if (!same && year) return year;
    return withYear((same ? (vals[0] ? T('Every month') : T('Not set')) : T('Changes by month')) + cycle);
  }

  /**
   * One group of the planner at a time, as Balance's sections are: its total and its share of the income, a bar with a
   * part for each line, each line's square the colour of its part, so the list is the bar's legend; the debt capacity
   * sits with the debts. A line with nothing in the month has an empty square. Tap a line to change it.
   */
  function planPanel(p, c, g, m) {
    const gr = c.groups[g], mo = c.months[m], total = gr.total[m];
    const tracked = S.spending.tracked, isTracked = (l) => g === 'expense' && tracked.some((t) => M.sameName(t, l.name));
    const live = gr.lines.filter((l) => c.values[l.id][m] > 0);
    const hues = shades(groupFamily[g], live.length); // each line with something in the month, a step of the group's family
    const rows = gr.lines.map((l) => {
      const val = c.values[l.id][m], hue = hues[live.indexOf(l)];
      const tags = (l.salary && g === 'income' ? `<span class="tag">${T('Salary')}</span>` : '') + (isTracked(l) ? `<span class="tag">${T('Tracked')}</span>` : '');
      return `<button class="row" data-act="open" data-dlg="line" data-id="${esc(l.id)}" data-key="line-${esc(l.id)}">
          <span class="words"><span class="name">${hue ? swatch(hue) : swatch('none', true)}${esc(l.name || T('Untitled'))}${tags}</span><span class="detail">${lineDetail(p, l, c, m)}</span></span>
          <span class="value${val ? '' : ' zero'}">${num(val)}${val && total > 0 ? `<small>${pct(val / total)}</small>` : ''}</span>
        </button>`;
    }).join('');
    const cap = g !== 'debt' ? '' : `<button class="seccap" data-act="open" data-dlg="capacity" data-key="sec-cap" aria-label="${T('How debt capacity is worked out')}">
          <span class="lbl">${T('Debt capacity')}${icon('info')}</span>
          <span class="seccap-fig${mo.capacity < 0 ? ' short' : ''}">${num(mo.capacity)}<small>${T('{p} of the salary', { p: pct(mo.capacityPct) })}</small></span></button>`;
    const add = `<button class="row add" data-act="add-line" data-group="${g}" data-key="add-${g}">${icon('plus', { cls: 'plus' })}<span class="words"><span class="name">${T(groupAdd[g])}</span></span></button>`;
    const share = g !== 'income' && mo.income > 0 ? ` · ${T('{p} of the income', { p: pct(total / mo.income) })}` : '';
    return `<div class="card bal-panel plan-panel tone-${groupFamily[g]}" role="region" aria-label="${esc(T(groupName[g]))}" data-key="plan-panel-${g}">
        <div class="bal-sum">${VEIL}
          <span class="lbl">${T(groupName[g])}${share}</span>
          <span class="bal-fig fig">${num(total)}</span>
          ${split(live.map((l, k) => ({ v: c.values[l.id][m], c: hues[k] })), 'in')}
          ${cap}
        </div>${rows}${add}</div>`;
  }

  // The year as budget capacity, after a car's velocity bar: each column is its month's whole income, up to the line,
  // filled from the bottom by expenses, savings and debt: in one light that belongs to the axis: lit at its foot,
  // dark toward its value, the same in every month (js/light.js), with a line where it ends. The dark track left up to 100% is what is left over; above it lies a rust zone, and what reaches
  // into it (what the month plans past its income) is darkened.
  const LINE = 80; // the whole income (100%), in % of the columns' height, told by the ground turning rust, not by a line; above it is room for a month that goes past it
  function usage(x) {
    const out = x.expense + x.saving + x.debt, left = x.income - out;
    if (!(x.income > 0)) return out > 0 ? T('No income for {v} planned', { v: money(out) }) : T('Nothing planned yet');
    if (Math.abs(left) < 1) return T('{p} of the income assigned', { p: pct(1) });
    return T(left > 0 ? '{p} assigned · {q} left' : '{p} assigned · {q} short', { p: pct(out / x.income), q: pct(Math.abs(left) / x.income) });
  }
  function capacityColumn(x, i, on) {
    const out = x.expense + x.saving + x.debt, used = x.income > 0 ? out / x.income : out > 0 ? Infinity : 0;
    const h = (v) => (x.income > 0 ? Math.max(0, v) / x.income * LINE : 0);
    // drawn top to bottom; each part with another drawn under it gives 2px to the gap, so the stack still ends where it should
    const parts = [];
    let under = false, at = 0;
    const part = (v, attrs) => {
      if (v <= 0.05) return;
      parts.unshift(`<i ${attrs(under ? `calc(${v.toFixed(2)}% - 2px)` : `${v.toFixed(2)}%`)};--at:${at.toFixed(2)}"></i>`);
      under = true;
      at += v;
    };
    for (const k of ['expense', 'saving', 'debt']) part(h(x[k]), (ht) => `class="y-${k}" style="height:${ht}`);
    if (!(x.income > 0) && out > 0) parts.push('<i class="over all" style="bottom:0;height:100%"></i>');
    else if (used > 1.0005) parts.push(`<i class="over" style="bottom:${LINE}%;height:${(Math.min(used - 1, (100 - LINE) / LINE) * LINE).toFixed(2)}%"></i>`);
    // the chosen month's share sits just over its bars
    const top = !(x.income > 0) ? (out > 0 ? 100 : 0) : Math.min(used, 100 / LINE) * LINE;
    const tag = on ? `<b class="ypct${used > 1.0005 ? ' short' : ''}" style="bottom:calc(${top.toFixed(2)}% + 6px)">${x.income > 0 ? pct(used) : '–'}</b>` : '';
    return `<button class="ycol${on ? ' on' : ''}" data-act="month" data-m="${i}" data-key="ycol-${i}" aria-label="${esc(monthName(i, 'long'))}: ${esc(usage(x))}" aria-pressed="${on}"><span class="ystack" style="--m:${i}">${parts.join('')}</span>${tag}</button>`;
  }
  function yearChart(c, m) {
    const cols = c.months.map((x, i) => capacityColumn(x, i, i === m)).join('');
    const names = c.months.map((x, i) => `<span${i === m ? ' class="on"' : ''}><span>${esc(monthName(i).slice(0, 1))}<small>${esc(monthName(i).slice(1, 3))}</small></span></span>`).join('');
    const mo = c.months[m], short = mo.surplus < 0, out = mo.expense + mo.saving + mo.debt;
    const fig = `<b class="fig${short ? ' short' : ''}" data-n="${Math.round(Math.abs(mo.surplus))}">${money(Math.abs(mo.surplus))}</b>`;
    const said = mo.income > 0 ? T(short ? '{p} assigned · {v} short' : '{p} assigned · {v} left over', { p: pct(out / mo.income), v: fig }) : esc(usage(mo));
    const key = [['expense', T('Expenses')], ['saving', T('Savings')], ['debt', T('Debt')]].map(([k, name]) => `<span><i class="y-${k}"></i>${name}</span>`).join('')
      + `<span><i class="free"></i>${T('Left over')}</span>`;
    // the axis: a tick every 10% of the income, longer at 0, 50% and 100%, red past it; no figures, so the bars
    // get the width and the chosen month's share is the one number on the plot
    const ticks = Array.from({ length: 13 }, (_, k) => `<i class="ytick${k % 5 ? '' : ' big'}${k > 10 ? ' red' : ''}" style="bottom:${(k / 10 * LINE).toFixed(1)}%"></i>`).join('');
    // how far up the plot each kind goes in the year, from the lowest it starts to the highest it ends: its light spans that
    const span = { expense: [100, 0], saving: [100, 0], debt: [100, 0] };
    c.months.forEach((x) => {
      let at = 0;
      for (const k of ['expense', 'saving', 'debt']) {
        const v = x.income > 0 ? Math.max(0, x[k]) / x.income * LINE : 0;
        if (v > 0.05) { span[k] = [Math.min(span[k][0], at), Math.max(span[k][1], Math.min(100, at + v))]; at += v; }
      }
    });
    const light = Object.entries(span).map(([k, [lo, hi]]) => `--${k}-foot:${Math.min(lo, 99).toFixed(2)};--${k}-head:${Math.max(hi, Math.min(lo, 99) + 1).toFixed(2)}`).join(';');
    return `<section class="ychart" style="${light}" aria-label="${T('Budget capacity')} · ${c.year}">
        <div class="yhead"><span class="lbl">${T('Budget capacity')}\u00A0·\u00A0${c.year}</span>
          <button class="yweeks lbl" data-act="open" data-dlg="weeks" aria-label="${T('How the weeks are counted')}: ${I.n(mo.weeks, 'week')}">${I.n(mo.weeks, 'week')}${icon('info')}</button></div>
        <div class="ykey" aria-hidden="true">${key}</div>
        <div class="yplot">
          <div class="yaxis" aria-hidden="true"><i class="yspine" style="height:${LINE}%"></i><i class="yspine red" style="bottom:${LINE}%"></i>${ticks}</div>
          <div class="ycols" data-key="ycols">${cols}</div>
          <i class="ylight" data-keep aria-hidden="true"></i>
        </div>
        <div class="ymonths" aria-hidden="true">${names}</div>
        <div class="ymonth mfigs"><span class="lbl">${esc(monthName(m, 'long'))}</span><span class="ysay">${said}</span></div>
      </section>`;
  }

  function restoreNotice() {
    if (!S.data.fresh || ui.hideRestore) return '';
    return `<div class="notice" data-key="notice-restore">${icon('download', { cls: 'lead' })}<div class="words"><b>${T('Coming from a backup?')}</b>${T('Restore it from Google Drive or a file in Settings, or start filling in this planner.')}
      <div class="actions"><button class="btn" data-act="tab" data-tab="settings">${T('Restore')}</button><button class="btn" data-act="hide-restore">${T('Start fresh')}</button></div></div></div>`;
  }

  function renderPlanner() {
    const p = plan(), c = M.computePlan(p, settings()), m = shownMonth(p);
    const grp = M.GROUPS.includes(ui.planGroup) ? ui.planGroup : 'expense';
    const years = strip('years', S.plans.map((x) => ({ id: x.id, label: String(x.year), on: x.id === p.id,
      // the year that is open, tapped again, opens what manages it
      ...(x.id === p.id ? { label: `${x.year}${icon('pencil')}`, attrs: `data-act="open" data-dlg="year" aria-label="${x.year}, ${T('Manage this planner')}"` }
        : { attrs: `data-act="open-plan" data-id="${esc(x.id)}"` }) })), '', T('Planners'));
    return `
      <div class="stage">${SCENE}
      ${restoreNotice()}
      ${lead(years, backupBtn() + roundBtn('data-act="open" data-dlg="new-year"', 'plus', T('New planner')))}
      ${yearChart(c, m)}
      ${strip('groups', M.GROUPS.map((g) => ({ id: g, label: T(groupName[g]), on: g === grp, attrs: `data-act="plan-group" data-group="${g}"` })), 'bal-strip', T('Planner sections'))}
      </div>
      ${planPanel(p, c, grp, m)}
      <p class="hint">${T('Each month runs from its payday to the next one. Weekly lines count the Sundays in between.')}</p>`;
  }

  // ---------------------------------------------------------------- spending
  function periodChoices() {
    // three pay periods: the one before this one (its bills still count until they are ticked off, and an expense may be
    // written down late), the one running now, and the next one (for a payday that comes early, as December's does:
    // its budgets and bills to start on while this period's are still open). Older ones stay in the data, unshown.
    const n = nowPeriod();
    return [1, 0, -1].map((i) => { const d = new Date(n.year, n.month - i, 1); return M.periodKey(d.getFullYear(), d.getMonth()); });
  }
  function renderSpending() {
    if (ui.periodKey && !periodChoices().includes(ui.periodKey)) ui.periodKey = null; // a period that has since moved out of the three
    const key = ui.periodKey || nowKey(), sp = M.computeSpending(S.data, key);
    const per = sp.period;
    const periods = strip('periods', periodChoices().map((k) => { const q = M.keyPeriod(k); return { id: k, label: `${esc(monthName(q.month))} ${String(q.year).slice(2)}`, on: k === key, now: k === nowKey(), attrs: `data-act="period" data-key-period="${k}"` }; }), 'months', T('Pay periods'));
    // each budget as a tile, two to a row: what is left of it (or how far over), a bar of what is spent, its amount
    const tiles = sp.envelopes.map((e) => {
      const over = e.left < 0;
      return `<button class="tile" data-act="open" data-dlg="envelope" data-name="${esc(e.name)}" data-key="env-${esc(e.name)}">
        <span class="tile-name">${esc(e.name)}${e.own ? ` <span class="tag">${T('Own budget')}</span>` : ''}</span>
        <span class="tile-fig${over ? ' over' : ''}">${num(e.left)}</span>
        <span class="track${over ? ' over' : ''}" aria-hidden="true"><span style="width:${Math.min(100, e.share * 100)}%"></span></span>
        <span class="tile-foot">${over ? T('over {budget}', { budget: money(e.budget) }) : T('left of {budget}', { budget: money(e.budget) })}</span>
      </button>`;
    }).join('');
    const add = `<button class="tile add" data-act="open" data-dlg="track" data-key="env-add">${icon('plus', { cls: 'plus' })}<span>${T('Track another expense')}</span></button>`;
    // the period's other expenses, ticked off here once paid
    const bills = sp.bills.length ? `<div class="sec-head"><h2 class="section">${T('Bills to pay')}</h2><span class="sec-sum">${num(sp.unpaid)}</span></div>
      <div class="card list">${billRows(sp)}</div><p class="hint">${key < nowKey() ? T('Tick a bill once it is paid: until then it still counts in what is free to use.') : T('Tick a bill once it is paid.')}</p>` : '';
    const noPlan = !sp.plan ? `<p class="hint">${T('There is no {y} planner yet, so budgets start at nothing. Add one on the Planner page.', { y: per.year })}</p>` : '';
    return `
      <div class="stage">${SCENE}
      ${freeCard(M.computeBalance(S.data, today()))}
      ${lead(periods, backupBtn())}
      </div>
      <div class="below">
      <div class="sec-head"><h2 class="section">${T('Budgets')}</h2><span class="sec-sum">${num(sp.left)}<small>${T('left of {budget}', { budget: money(sp.budget) })}</small></span></div>
      <div class="tiles">${tiles}${add}</div>
      ${noPlan}
      <p class="hint">${T("A budget is the planner's amount for this month, unless you set your own for this period. Expenses you don't track are bills.")}</p>
      ${bills}
      </div>`;
  }

  /** A chart's scale: up to three steps of 1, 2, 2.5 or 5 times a power of ten, the top a whole step at or over `max`. */
  function niceScale(max) {
    const mag = Math.pow(10, Math.floor(Math.log10(max / 3)));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s * 3 >= max);
    const top = step * Math.ceil(max / step), ticks = [];
    for (let v = step; v <= top + step / 1e6; v += step) ticks.push(v);
    return { top, ticks };
  }

  /**
   * Free to use until payday: the main reading on Balance and on Spending. What you have to spend (the everyday
   * accounts, less what is saved in the pots), less what the pay period still needs (what is left in the budgets and
   * the bills still to pay): one figure, how many days are left, and how far through the pay period today is, with no
   * words between the figure and its bar. A tap shows the sum, month by month, and the switch that counts
   * the next pay period too, when its pay comes early: then it is free until that period's payday.
   */
  function freeCard(b) {
    const free = b.free, per = b.spending.period;
    const start = M.dayNo(per.start), next = M.dayNo(b.until), now = M.dayNo(b.today);
    const left = Math.max(1, next - now), len = Math.max(1, next - start), dayIn = Math.min(len, Math.max(1, now - start + 1));
    return `<button class="free full" data-act="open" data-dlg="free" data-key="free" aria-label="${T('How free to use is worked out')}">
        <span class="lbl">${T('Free to use until {d}', { d: esc(longDate(b.until)) })}${icon('info')}</span>
        <span class="free-top"><span class="free-fig${free < 0 ? ' short' : ''}">${num(free)}</span>
          <span class="free-pace">${left === 1 ? T('1 day left') : T('{n} days left', { n: left })}</span></span>
        <span class="free-run" aria-hidden="true"><i style="width:${((dayIn / len) * 100).toFixed(2)}%"></i></span>
        <span class="free-days"><span>${T('Paid {d}', { d: esc(dayMonth(per.start)) })}</span><span>${T('Day {n} of {t}', { n: dayIn, t: len })}</span><span>${T('Payday {d}', { d: esc(dayMonth(b.until)) })}</span></span>
      </button>`;
  }
  /** A pay period's bills: tick one once it is paid; one paid every few months shows what is set aside for it meanwhile. */
  function billRows(sp) {
    return sp.bills.map((x) => x.due ? `<button class="row${x.paid ? ' paid' : ''}" data-act="paid" data-name="${esc(x.name)}" data-key="bill-${esc(x.name)}" aria-pressed="${x.paid}">
        <span class="tick${x.paid ? ' on' : ''}" aria-hidden="true">${x.paid ? icon('check', { w: 2 }) : ''}</span>
        <span class="words"><span class="name">${esc(x.name)}</span>${x.every > 1 ? `<span class="detail">${x.months.map((i) => esc(monthName(i))).join(' + ')}</span>` : ''}</span><span class="value">${num(x.amount)}</span></button>`
      : `<div class="row aside" data-key="bill-${esc(x.name)}"><span class="tick wait" aria-hidden="true"></span>
        <span class="words"><span class="name">${esc(x.name)}</span><span class="detail">${T('Set aside for {month}', { month: esc(monthName(x.next, 'long')) })}${x.months.length > 1 ? ' · ' + x.months.map((i) => esc(monthName(i))).join(' + ') : ''}</span></span><span class="value">${num(x.amount)}</span></div>`).join('');
  }

  // ---------------------------------------------------------------- balance
  /*
   * Balance: the free card, then four sections in a strip, as the pay periods are on Spending (accounts, savings,
   * funds, the salary); under it, the chosen section. One colour family for each kind of money: silver to spend from,
   * emerald set aside (as savings are on the Planner), heather for the long term; each account or fund a step of it.
   */
  const kindName = { spending: 'To spend from', savings: 'Savings account', credit: 'Owed on a card', investment: 'Investment, not counted' };
  const fundKind = { pension: 'Pension', severance: 'Severance', other: 'Fund' };
  const kindFamily = { spending: 'silver', savings: 'emerald' }; // the kinds counted in what you have
  const balTabs = [['accounts', 'Accounts'], ['savings', 'Savings'], ['funds', 'Funds'], ['salary', 'Salary']];
  const monthYear = (iso) => { const d = fromIso(iso); return d ? d.toLocaleDateString(loc(), { month: 'short', year: 'numeric' }).replace('.', '') : ''; };
  const riseText = (r) => (r.rise != null ? `${r.rise >= 0 ? '+' : ''}${(r.rise * 100).toFixed(1)}%` : '');
  const compact = (v) => new Intl.NumberFormat(I.lang === 'es' ? 'es-CO' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v); // 20M, not 20m
  const percentOf = (v, total) => (total > 0 ? Math.max(0, Math.min(100, (v / total) * 100)) : 0);
  /** The picture behind a page's top; it goes up slower than the page does (css/app.css, .scene). */
  const SCENE = '<div class="scene" aria-hidden="true"><i data-keep></i></div>';
  /** The light on a section's total, in its money's colour (css/app.css, .veil). */
  const VEIL = '<i class="veil" data-keep aria-hidden="true"></i>';
  const swatch = (c, ring) => `<i class="sw${ring ? ' ring' : ''}" style="background:${c}" aria-hidden="true"></i>`;
  /** A bar in parts, 2px apart, each as long as its share: [{ v, c }]; parts with nothing in them are left out. */
  function split(parts, cls) {
    const live = parts.filter((p) => p.v > 0), total = live.reduce((s, p) => s + p.v, 0);
    if (!total) return `<span class="bal-split empty ${cls || ''}" aria-hidden="true"></span>`;
    return `<span class="bal-split ${cls || ''}" aria-hidden="true">${live.map((p) => `<i style="flex:${(p.v / total).toFixed(4)} 1 0;--c:${p.c}"></i>`).join('')}</span>`;
  }
  const addRow = (dlg, label) => `<button class="row add" data-act="add" data-what="${dlg}" data-key="add-${dlg}">${icon('plus', { cls: 'plus' })}<span class="words"><span class="name">${label}</span></span></button>`;

  function renderBalance() {
    const b = M.computeBalance(S.data, today());
    const tab = balTabs.some((t) => t[0] === ui.balTab) ? ui.balTab : 'accounts', name = balTabs.find((t) => t[0] === tab)[1];
    const kindSum = (k) => b.accounts.filter((a) => a.kind === k).reduce((s, a) => s + a.amount, 0);
    const december = b.pots.reduce((s, p) => s + p.estimate, 0) + kindSum('savings');
    const sections = strip('balance', balTabs.map(([id, label]) => ({ id, label: T(label), on: id === tab, attrs: `data-act="bal-tab" data-tab="${id}"` })), 'bal-strip', T('Balance sections'));
    const panel = tab === 'accounts' ? accountsPanel(b) : tab === 'savings' ? savingsPanel(b, december) : tab === 'funds' ? fundsPanel(b) : salaryPanel(b);
    return `
      <div class="stage">${SCENE}
      ${freeCard(b)}
      ${lead(sections, backupBtn())}
      </div>
      <div class="card bal-panel tone-${tabFamily[tab]}" role="region" aria-label="${esc(T(name))}" data-key="bal-panel-${tab}">${panel}</div>`;
  }
  /**
   * Accounts: what you have, in a bar with a part for each account it counts (to spend from, or saved), then each
   * account, its colour beside its name, so the list is the bar's legend. A card's debt comes off what you have and an
   * investment is kept out of it: neither has a part in the bar, and each says so.
   */
  function accountsPanel(b) {
    const counted = b.accounts.filter((a) => a.kind === 'spending' || a.kind === 'savings');
    // each kind its family, and each of its accounts a step of it, in the accounts' order
    const ofKind = (k) => counted.filter((a) => a.kind === k);
    const hues = Object.fromEntries(Object.keys(kindFamily).map((k) => [k, shades(kindFamily[k], ofKind(k).length)]));
    const colour = (a) => (kindFamily[a.kind] ? hues[a.kind][ofKind(a.kind).indexOf(a)] || null : null);
    const rows = b.accounts.map((a) => {
      const c = colour(a), aside = a.kind === 'credit' ? T('Owed on a card') : a.kind === 'investment' ? T('Investment, not counted') : '';
      return `<button class="row" data-act="open" data-dlg="account" data-id="${esc(a.id)}" data-key="acct-${esc(a.id)}">
        <span class="words"><span class="name">${c ? swatch(c) : swatch('none', true)}${esc(a.name || T('Untitled'))}</span>${aside ? `<span class="detail">${aside}</span>` : ''}</span>
        <span class="value${a.amount ? '' : ' zero'}">${num(a.kind === 'credit' ? -a.amount : a.amount)}</span></button>`;
    }).join('');
    return `<div class="bal-sum">${VEIL}
        <span class="lbl">${T('What you have')}</span>
        <span class="bal-fig fig${b.have < 0 ? ' short' : ''}">${num(b.have)}</span>
        ${counted.length ? split(counted.map((a) => ({ v: a.amount, c: colour(a) })), 'in') : ''}
      </div>${rows}${addRow('account', T('Add account'))}`;
  }

  /** Savings: what is saved and how far along December's estimate it is, then each pot with its own bar. */
  function savingsPanel(b, december) {
    const pots = b.pots.map((p) => {
      const has = p.estimate > 0, part = has ? Math.min(1, Math.max(0, p.saved / p.estimate)) : 0;
      return `<button class="row pot" data-act="open" data-dlg="pot" data-id="${esc(p.id)}" data-key="pot-${esc(p.id)}">
        <span class="words"><span class="pot-top"><span class="name">${esc(p.name || T('Untitled'))}</span><span class="value${p.saved ? '' : ' zero'}">${num(p.saved)}</span></span>
          ${has ? `<span class="track pot-track" aria-hidden="true"><span style="width:${(part * 100).toFixed(2)}%"></span></span>` : ''}
          <span class="pot-foot">${has ? `<span>${T("{p} of December's", { p: pct(part) })}</span>` : ''}<span>${T('By December: {v}', { v: money(p.estimate) })}</span></span></span></button>`;
    }).join('');
    // a savings account shows with the pots too, and opens the same as it does under Accounts
    const saving = b.accounts.filter((a) => a.kind === 'savings'), hues = shades(kindFamily.savings, saving.length); // the steps they have under Accounts
    const accts = saving.map((a, i) => `<button class="row" data-act="open" data-dlg="account" data-id="${esc(a.id)}" data-key="sav-${esc(a.id)}">
        <span class="words"><span class="name">${esc(a.name || T('Untitled'))}</span><span class="detail">${swatch(hues[i])}${T('Savings account')}</span></span><span class="value${a.amount ? '' : ' zero'}">${num(a.amount)}</span></button>`).join('');
    return `<div class="bal-sum">${VEIL}
        <span class="lbl">${T('Saved')}</span>
        <span class="bal-fig fig">${num(b.saved)}</span>
        ${december > 0 ? `<span class="track bal-prog" aria-hidden="true"><span style="width:${percentOf(b.saved, december).toFixed(2)}%"></span></span>
        <span class="pot-foot"><span>${T("{p} of December's", { p: pct(b.saved / december) })}</span><span>${T('By December: {v}', { v: money(december) })}</span></span>` : ''}
      </div>${pots}${accts}${addRow('pot', T('Add savings pot'))}`;
  }

  /** Funds: what is in them, a bar with a part for each, then each fund. */
  function fundsPanel(b) {
    const hues = shades('heather', b.funds.length); // each fund a step of heather, in the funds' order
    const rows = b.funds.map((f, i) => `<button class="row" data-act="open" data-dlg="fund" data-id="${esc(f.id)}" data-key="fund-${esc(f.id)}">
        <span class="words"><span class="name">${esc(f.name || T('Untitled'))}</span><span class="detail">${swatch(hues[i])}${T(fundKind[f.kind])}</span></span><span class="value${f.amount ? '' : ' zero'}">${num(f.amount)}</span></button>`).join('');
    return `<div class="bal-sum">${VEIL}
        <span class="lbl">${T('In funds')}</span>
        <span class="bal-fig fig">${num(b.fundsTotal)}</span>
        ${b.funds.length ? split(b.funds.map((f, i) => ({ v: f.amount, c: hues[i] })), 'in') : ''}
      </div>${rows}${addRow('fund', T('Add fund'))}`;
  }

  /*
   * Salary: on top, the salary picked (the one paid now, to start with), then each
   * salary over time as a line, shaded under, from the first one to today; past today, dotted in gold, a salary still to
   * come or an estimate. Touch or drag along the chart (or use the
   * arrow keys) to pick another salary: the top shows it, as the year it began in; a tap there opens it. A salary with
   * no date has no place on the chart, so it is listed under it; with fewer than two dated, every salary is listed.
   */
  function salaryPanel(b) {
    const dated = b.salaries.filter((r) => fromIso(r.date));
    const chart = dated.length >= 2 ? salaryChart(b, dated) : '';
    const listed = (chart ? b.salaries.filter((r) => !fromIso(r.date)) : b.salaries.slice().reverse()).map((r) => salaryRow(r)).join('');
    const cur = b.currentSalary;
    const about = cur ? [esc(cur.company || T('Untitled')), cur.date ? T('since {when}', { when: esc(monthYear(cur.date)) }) : '', riseText(cur)].filter(Boolean).join(' · ') : '';
    const head = chart ? '' : `<div class="bal-sum">${VEIL}
        <span class="lbl">${T('Salary now')}</span>
        ${cur ? `<span class="bal-fig fig">${num(cur.amount)}</span><span class="bal-note">${about}</span>` : `<span class="bal-note">${T('Add your salary to see it over the years.')}</span>`}
      </div>`;
    return `${head}${chart}${listed}${addRow('salary', T('Add salary'))}`;
  }
  /** A salary as a row that opens it: who, the month it started, the rise. */
  function salaryRow(r) {
    return `<button class="row" data-act="open" data-dlg="salary" data-id="${esc(r.id)}" data-key="sal-${esc(r.id)}">
        <span class="words"><span class="name">${esc(r.company || T('Untitled'))}${r.est ? `<span class="tag">${T('Estimate')}</span>` : ''}</span><span class="detail">${fromIso(r.date) ? esc(monthYear(r.date)) : T('No date')}${r.rise != null ? ` · ${riseText(r)}` : ''}</span></span>
        <span class="value">${num(r.amount)}</span></button>`;
  }
  /** What the top of the salary card says of a salary: the one paid now, one to come, an estimate, or the year it began. */
  function salarySaid(b, r) {
    const d = fromIso(r.date), now = b.currentSalary && r.id === b.currentSalary.id, ahead = d > b.today;
    const label = now ? T('Salary now') : r.est ? T('Estimate for {y}', { y: d.getFullYear() }) : ahead ? T('Salary from {when}', { when: esc(monthYear(r.date)) })
      : T('Salary in {y}', { y: d.getFullYear() });
    const when = now ? T('since {when}', { when: esc(monthYear(r.date)) }) : r.est ? esc(monthYear(r.date)) : ahead ? '' : T('from {when}', { when: esc(monthYear(r.date)) });
    return { label, note: [esc(r.company || T('Untitled')), when, riseText(r)].filter(Boolean).join(' · ') };
  }
  function salaryChart(b, dated) {
    const n = dated.length, f = (v) => v.toFixed(1);
    // time in months, a day a 31st of one
    const mo = (d) => d.getFullYear() * 12 + d.getMonth() + (d.getDate() - 1) / 31;
    const ms = dated.map((r) => mo(fromIso(r.date))), tm = mo(b.today), t0 = ms[0];
    const later = ms.filter((m) => m > tm);
    const t1 = Math.max(tm, later.length ? later[later.length - 1] + 4 : tm, t0 + 1);
    const { top, ticks } = niceScale(Math.max(1, ...dated.map((r) => r.amount)) * 1.1);
    const W = 314, H = 150, pl = 30, pr = 6;
    const X = (m) => pl + ((m - t0) / (t1 - t0)) * (W - pl - pr), Y = (v) => H - (Math.max(0, Math.min(top, v)) / top) * H;
    // each salary level until the next begins: drawn solid up to today, dotted from it
    const P = [];
    dated.forEach((r, i) => { if (i) P.push([ms[i], dated[i - 1].amount]); P.push([ms[i], r.amount]); });
    P.push([t1, dated[n - 1].amount]);
    const cut = Math.min(Math.max(tm, t0), t1), past = [], ahead = [];
    P.forEach((p, k) => {
      if (p[0] <= cut) past.push(p);
      if (k && P[k - 1][0] < cut && p[0] > cut) { past.push([cut, P[k - 1][1]]); ahead.push([cut, P[k - 1][1]]); }
      if (p[0] >= cut) ahead.push(p);
    });
    // the steps' corners eased a little, less where a step is short
    const EASE = 4;
    const path = (pts) => {
      const q = pts.map(([m, v]) => [X(m), Y(v)]).filter((p, k, all) => !k || Math.hypot(p[0] - all[k - 1][0], p[1] - all[k - 1][1]) > 0.01);
      const go = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return `${f(a[0] + (b[0] - a[0]) * d / l)} ${f(a[1] + (b[1] - a[1]) * d / l)}`; };
      return q.map((p, k) => {
        if (!k) return `M${f(p[0])} ${f(p[1])}`;
        if (k === q.length - 1) return `L${f(p[0])} ${f(p[1])}`;
        const a = q[k - 1], b = q[k + 1], r = Math.min(EASE, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(b[0] - p[0], b[1] - p[1]) / 2);
        return `L${go(p, a, r)}Q${f(p[0])} ${f(p[1])} ${go(p, b, r)}`;
      }).join('');
    };
    // each salary's dot: on its step, just past the eased corner
    const dotX = dated.map((r, i) => X(ms[i]) + (i ? Math.min(EASE, (X(i < n - 1 ? ms[i + 1] : t1) - X(ms[i])) / 2) : 0));
    const out = [];
    ticks.forEach((v) => out.push(`<path class="grid" d="M${pl} ${f(Y(v))}H${W}"/><text x="${pl - 6}" y="${f(Y(v) + 3.5)}" text-anchor="end">${esc(compact(v))}</text>`));
    // drawn in from the left as the chart comes in (js/motion.js draw), each salary's dot popping in as the line reaches it
    const shown = past.length > 1, x0 = X(t0) - 3, x1 = X(t1) + 3, along = (x) => ((x - x0) / (x1 - x0)).toFixed(3);
    // under the line, a light of its own colour that follows each step, its grain scattering away below it
    const want = [ui.salId, b.currentSalary && b.currentSalary.id].map((id) => dated.findIndex((r) => r.id === id)).find((k) => k >= 0);
    const pick = want != null ? want : n - 1;
    const under = shown ? `${path(past)}V${H}H${f(X(t0))}Z` : '';
    // where that light lies, as wide as what the line's draw-in uncovers: each salary's side to side and top, and the shape it stays in (js/light.js spray)
    const steps = dated.map((r, i) => [X(ms[i]), X(Math.min(cut, i < n - 1 ? ms[i + 1] : t1)), Y(r.amount)]).filter(([x, to, y]) => to > x && H - y > 0.5);
    const light = shown ? `<span class="sal-light sweep" data-keep style="left:${f(x0 / W * 100)}%;width:${f((x1 - x0) / W * 100)}%;height:${f(H / (H + 18) * 100)}%"
            data-from="${f(x0)}" data-wide="${f(x1 - x0)}" data-tall="${H}" data-near="${f(dotX[pick])}" data-steps="${steps.map((q) => q.map(f).join(' ')).join(',')}" data-shape="${under}"></span>` : '';
    out.push(`<g class="sweep"><rect class="box" x="${f(x0)}" y="-6" width="${f(x1 - x0)}" height="${H + 12}"/>`
      + `${shown ? `<path class="run" d="${path(past)}"/>` : ''}`
      + `${ahead.length > 1 ? `<path class="ahead" d="${path(ahead)}"/>` : ''}</g>`);
    if (later.length) out.push(`<path class="mark" d="M${f(X(tm))} 0V${H}"/>`);
    out.push(`<path class="axis" d="M${pl} ${H}H${W}"/>`);
    dated.forEach((r, i) => out.push(`<circle class="pt${r.est ? ' est' : ''}" data-at="${along(dotX[i])}" cx="${f(dotX[i])}" cy="${f(Y(r.amount))}" r="2.5"/>`));
    if (later.length) out.push(`<text class="today halo" x="${f(X(tm) - 4)}" y="9" text-anchor="end">${esc(T('Today'))}</text>`);
    // the salary picked, to start with the one paid now: its dot made bigger, its year under the axis in white, and
    // the first and last years where it leaves them room and they are other years; one of these for each salary, only the picked one showing
    const yearOf = (m) => Math.floor(m / 12), near = 34;
    const sel = dated.map((r, i) => {
      const x = X(ms[i]), anchor = x - X(t0) < 14 ? 'start' : X(t1) - x < 14 ? 'end' : 'middle';
      const xs = [];
      if (x - X(t0) >= near && yearOf(t0) !== yearOf(ms[i])) xs.push(`<text x="${f(X(t0))}" y="${H + 14}" text-anchor="start">${yearOf(t0)}</text>`);
      if (X(t1) - x >= near && yearOf(t1) !== yearOf(ms[i]) && yearOf(t1) !== yearOf(t0)) xs.push(`<text x="${f(X(t1))}" y="${H + 14}" text-anchor="end">${yearOf(t1)}</text>`);
      xs.push(`<text class="now" x="${f(x)}" y="${H + 14}" text-anchor="${anchor}">${yearOf(ms[i])}</text>`);
      return `<g class="sal-sel${i === pick ? ' on' : ''}" data-i="${i}"><circle class="dot${r.est ? ' est' : ''}" data-at="${along(dotX[i])}" cx="${f(dotX[i])}" cy="${f(Y(r.amount))}" r="4.5"/>${xs.join('')}</g>`;
    }).join('');
    const said = dated.map((r) => salarySaid(b, r));
    const heads = dated.map((r, i) => `<button class="sal-head${i === pick ? ' on' : ''}" data-act="open" data-dlg="salary" data-id="${esc(r.id)}" data-i="${i}" data-key="sal-head-${esc(r.id)}">
        <span class="lbl">${said[i].label}${icon('chevron', { cls: 'go' })}</span>
        <span class="bal-fig fig" data-n="${r.amount}">${money(r.amount)}</span>
        <span class="bal-note">${said[i].note}</span></button>`).join('');
    const tell = (i) => plain(`${said[i].label}: ${money(dated[i].amount)}, ${said[i].note}`);
    // how far it has come: from the first salary to the latest that has happened
    const real = dated.filter((r) => !r.est && fromIso(r.date) <= b.today);
    let sum = '';
    if (real.length >= 2) {
      const a = real[0], z = real[real.length - 1], yrs = (fromIso(z.date) - fromIso(a.date)) / 31557600000, k = a.amount > 0 ? z.amount / a.amount : null;
      if (k) sum = T('×{f} since {when}', { f: (Math.round(k * 10) / 10).toLocaleString(loc()), when: esc(monthYear(a.date)) })
        + (yrs >= 1 ? ` · ${T('{p} a year on average', { p: pct(Math.pow(k, 1 / yrs) - 1) })}` : '');
    }
    const key = `${shown ? `<span><i class="k-run"></i>${T('Salary')}</span>` : ''}${ahead.length > 1 ? `<span><i class="k-ahead"></i>${later.some((m, k) => dated[n - later.length + k].est) ? T('Estimate') : T('Still to come')}</span>` : ''}`;
    return `<div class="sal-heads">${VEIL}${heads}</div>
      <div class="sal" data-key="sal-chart">
        <div class="sal-chart">${light}
          <svg class="line-chart" viewBox="0 0 ${W} ${H + 18}" aria-hidden="true">${out.join('')}${sel}</svg>
          <div class="sal-pick" tabindex="0" role="slider" aria-label="${T('Salaries')}" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${pick}" aria-valuetext="${esc(tell(pick))}"
            data-xs="${ms.map((m) => f(X(m))).join(' ')}" data-w="${W}" data-says="${esc(JSON.stringify(dated.map((r, i) => tell(i))))}" data-ids="${esc(dated.map((r) => r.id).join(' '))}"></div>
        </div>
        ${ahead.length > 1 ? `<div class="line-key" aria-hidden="true">${key}</div>` : ''}
        ${sum ? `<p class="sal-sum">${sum}</p>` : ''}
      </div>`;
  }
  /** Picking a salary on the chart: its dot and year show, and the top of the card says it. */
  function pickSalary(el, i) {
    const n = el.dataset.xs.split(' ').length;
    i = Math.max(0, Math.min(n - 1, i));
    if (+el.getAttribute('aria-valuenow') === i) return;
    const panel = el.closest('.bal-panel'), was = $('.sal-head.on .bal-fig', panel);
    $$('.sal-sel', panel).forEach((g) => g.classList.toggle('on', +g.dataset.i === i));
    $$('.sal-head', panel).forEach((h) => h.classList.toggle('on', +h.dataset.i === i));
    el.setAttribute('aria-valuenow', i);
    el.setAttribute('aria-valuetext', JSON.parse(el.dataset.says)[i]);
    ui.salId = el.dataset.ids.split(' ')[i];
    const light = $('.sal-light', panel);
    if (light) { light.dataset.near = $('.sal-sel.on .dot', panel).getAttribute('cx'); window.Light.spray(light); }
    MO.settle($('.sal-sel.on .dot', panel));
    MO.countUp($('.sal-head.on .bal-fig', panel), fmt, 0, 520, was && +was.dataset.n);
  }
  /** The salary whose start is nearest the finger. */
  function salaryAt(el, clientX) {
    const box = el.getBoundingClientRect();
    if (!(box.width > 0)) return;
    const x = ((clientX - box.left) / box.width) * +el.dataset.w, xs = el.dataset.xs.split(' ').map(Number);
    let best = 0;
    xs.forEach((v, k) => { if (Math.abs(v - x) <= Math.abs(xs[best] - x)) best = k; });
    pickSalary(el, best);
  }
  // ---------------------------------------------------------------- settings
  function backupState() {
    try { return A() && A().backupState ? JSON.parse(A().backupState()) : null; } catch (e) { return null; }
  }
  /**
   * Back up now, beside the switch of every page but Settings (which has it as its main button), where the plan's + is. In the Android app it sends a backup to Google
   * Drive at once, once Drive is connected (until then it opens the backup settings, on Settings); in a browser it
   * saves a backup file. While it runs the button rests; when it lands, a tick for a moment; if it fails, it says why.
   */
  function backupBtn() {
    const st = backupState(), q = ui.quick;
    const btn = (cls, ic, label, off) => `<button class="btn round head-backup${cls}" data-act="quick-backup" data-key="head-backup" aria-label="${label}"${off ? ' disabled aria-busy="true"' : ''}>${icon(ic)}</button>`;
    if (!st) return btn('', 'upload', T('Save a backup'));
    if (!st.connected) return btn('', 'upload', T('Set up Google Drive backup'));
    if (q && q.done) return btn(' done', 'check', T('Backed up'));
    const busy = !!(st.busy || q);
    return btn('', 'upload', busy ? T('Backing up…') : T('Back up now'), busy);
  }
  /** Follows a backup started from a page's head, as the Android app reports it: landed, failed (it says why) or let go. */
  function followQuick() {
    const q = ui.quick, st = backupState();
    if (!q || q.done) return;
    if (!st) { ui.quick = null; return; }
    if (st.busy) { q.seen = true; return; }
    const landed = !!(st.last && st.last >= q.since && !st.lastError);
    if (!landed && !q.seen && Date.now() - q.since < 6000) return; // asked, not started yet
    clearTimeout(q.timer);
    if (landed) {
      q.done = true;
      q.timer = setTimeout(() => { if (ui.quick === q) { ui.quick = null; render(); } }, 2400);
    } else {
      ui.quick = null;
      if (st.lastError) openDialog({ type: 'backup-failed', text: st.lastError });
    }
  }
  const FREQ = [['off', 'Off'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  const DAYS = { daily: 1, weekly: 7, monthly: 31 };
  /** Is the Drive backup late or failing? */
  function backupLate(st) {
    if (!st || st.frequency === 'off' || !st.connected) return false;
    if (st.lastError) return true;
    return !st.last || Date.now() - st.last > (DAYS[st.frequency] * 2 + 1) * 86400000;
  }
  const upFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  /** A row to tap, in a card on Settings: its sign, its name, what it is set to, and a chevron. */
  const tapRow = (act, sign, name, value, attrs, detail) => `<button class="row" data-act="${act}"${attrs || ''}>${icon(sign, { cls: 'sign' })}<span class="words"><span class="name">${name}</span>${detail ? `<span class="detail">${detail}</span>` : ''}</span>${value ? `<span class="value soft">${value}</span>` : ''}${icon('chevron', { cls: 'chev' })}</button>`;
  /** A section's head on Settings: its title and, quietly on the right, where the card under it stands. */
  const secHead = (title, state) => `<div class="sec-head"><h2 class="section">${title}</h2>${state ? `<span class="sec-state">${state}</span>` : ''}</div>`;
  /** The first line in a card on Settings: what to know about it, and the card's one button, if any. */
  const cardNote = (say, warn, btn) => `<div class="card-note">${say ? `<p${warn ? ' class="warn"' : ''}>${say}</p>` : ''}${btn ? `<div class="actions">${btn}</div>` : ''}</div>`;
  /**
   * Backups, at the top of Settings: on the picture, a card that says when the last one went, and its size or what
   * went wrong, where Balance has what is free to use; then the page's one button (Back up now; Connect until Drive is connected; in a browser, where Drive can't run, saving a
   * backup file). In the card, automatic backups (how often and on which network, in one dialog), restoring one,
   * saving a backup file, and who is signed in.
   */
  function backupStage() {
    const st = backupState(), q = ui.quick;
    // `more` sits beside when it went (a size); `line`, for what takes more words, under it
    const stage = (label, when, more, btn, line) => `<div class="stage">${SCENE}<div class="card last"><span class="lbl">${label}</span>
        <span class="last-top"><span class="last-when">${when}</span>${more ? `<span class="last-more">${more}</span>` : ''}</span>${line ? `<span class="last-say">${line}</span>` : ''}</div>${btn}</div>`;
    const btn = (act, label, off) => `<button class="btn lit seam" data-act="${act}" data-key="bk-main"${off ? ' disabled aria-busy="true"' : ''}>${label}</button>`;
    const wrong = (say) => `${icon('alert')}${say}`;
    if (!st) return stage(T('Backups'), T('Backup file'), '', btn('export', T('Save a backup file')));
    if (!st.connected) {
      return stage(T('Google Drive backup'), T('Not connected'), st.busy ? T('Working…') : '', btn('backup-connect', T('Connect Google Drive'), st.busy),
        st.busy ? '' : st.lastError ? wrong(T("Couldn't connect: {e}", { e: esc(st.lastError) })) : T('Connect it once, then backups run on their own.'));
    }
    const busy = !!(st.busy || q && !q.done);
    return stage(T('Last backup'), st.last ? esc(upFirst(ago(st.last))) : T('None yet'),
      busy ? T('Working…') : st.last && !st.lastError ? T('{size} in Google Drive', { size: kb(st.lastSize || 0) }) : '',
      btn('quick-backup', q && q.done ? icon('check') + T('Backed up') : busy ? T('Backing up…') : T('Back up now'), busy),
      !busy && st.lastError ? wrong(T('Last try failed: {e}', { e: esc(st.lastError) })) : '');
  }
  function backupCard() {
    const st = backupState(), row = tapRow;
    const fileRow = row('import', 'download', T('Restore from a file'), '', ' data-key="bk-import"');
    if (!st) return `<div class="card">${fileRow}</div>`;
    const saveRow = row('export', 'share', T('Save a backup file'), '', ' data-key="bk-export"');
    const setup = st.setupNeeded ? `<div class="pad"><p class="dlg-text" style="margin:0 0 8px">${T("Google lets the app into Drive only once it's registered in Google Cloud, a one-time setup (see the README). Register it with these two, exactly:")}</p>
          <div class="code-line">${esc(st.package || '')}</div><div class="code-line">SHA-1 ${esc(st.sha1 || '')}</div></div>` : '';
    if (!st.connected) return `<div class="card">${setup}${fileRow}${saveRow}</div>`;
    const often = FREQ.find(([v]) => v === st.frequency) || FREQ[0];
    return `<div class="card">${setup}
        ${row('open', 'calendar', T('Automatic backups'), T(often[1]), ' data-dlg="backup-auto" data-key="bk-auto"', st.wifiOnly ? T('Wi-Fi only') : T('Any network'))}
        ${row('open', 'download', T('Restore'), '', (st.busy ? ' disabled' : '') + ' data-dlg="restore-from" data-key="bk-restore"')}
        ${saveRow}
        <div class="row who">${icon('person', { cls: 'sign' })}<span class="words"><span class="name">${st.account ? T('Signed in') : T('Signed in to Google Drive')}</span>${st.account ? `<span class="detail">${esc(st.account)}</span>` : ''}</span><button class="quiet" data-act="backup-disconnect">${T('Disconnect')}</button></div></div>`;
  }
  /**
   * The next payday: the date (moved off a weekend as set), how far away it is, and, when it moved, why. From the pay
   * period running today, so it is the date that period ends on.
   */
  function nextPayday() {
    const s = settings(), now = today(), p = M.periodOf(now, s), date = M.period(p.year, p.month, s).next;
    const first = new Date(p.year, p.month + 1, 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const set = new Date(first.getFullYear(), first.getMonth(), Math.min(Math.max(1, s.payday || 25), last));
    const moved = M.dayNo(set) !== M.dayNo(date), away = M.dayNo(date) - M.dayNo(now);
    const wd = esc(set.toLocaleDateString(loc(), { weekday: 'long' }));
    const why = !moved ? '' : (s.shift || 'before') === 'after'
      ? T("Day {n} falls on a {wd}, so you're paid the Monday after.", { n: set.getDate(), wd })
      : T("Day {n} falls on a {wd}, so you're paid the Friday before.", { n: set.getDate(), wd });
    return { date, moved, why, away: away <= 1 ? T('Tomorrow') : T('{n} days away', { n: away }) };
  }
  const SHIFT = [['before', 'Friday before', 'Friday'], ['after', 'Monday after', 'Monday'], ['none', 'Same day', 'Same day']];
  /** The payday card on Settings: the next payday as its figure; the day of the month and the weekend rule as rows. */
  function paydayCard() {
    const s = settings(), nx = nextPayday(), shift = SHIFT.find(([v]) => v === (s.shift || 'before')) || SHIFT[0];
    return `${secHead(T('Payday'), esc(upFirst(longDate(nx.date))))}<div class="card">${cardNote((nx.why ? nx.why + ' ' : '') + nx.away + '.')}
        ${tapRow('open', 'calendar', T('Day of the month'), s.payday, ' data-dlg="payday" data-key="pay-day"')}
        ${tapRow('open', 'swap', T('On a weekend'), T(shift[1]), ' data-dlg="payday" data-key="pay-shift"')}</div>`;
  }
  /** The lock on Settings: on or off, in the Android app, on a phone with a screen lock of its own (js/lock.js). */
  function lockCard() {
    let state = '';
    try { state = A().lockState(); } catch (e) { /* a browser, or an older app */ }
    if (state !== 'on' && state !== 'off') return '';
    return `${secHead(T('Lock'))}${flip(T('Open with your fingerprint'), state === 'on', 'data-act="lock" data-key="lock-on"')}
      <p class="hint">${T("Asked when you open the app, and when you come back after a minute away. Your phone's PIN, pattern or password works too.")}</p>`;
  }
  function renderSettings() {
    return `
      ${backupStage()}
      ${backupCard()}
      <p class="hint">${backupState() ? T('A copy of everything goes to a Bóveda folder in your own Google Drive, as often as you choose. Restoring one replaces what is on this phone. Bóveda has no server.') : T('Backups to Google Drive run in the Android app. Here, keep a backup file instead.')}</p>
      ${paydayCard()}
      <p class="hint">${T("Each month runs from one payday to the next, so changing it changes every month's weeks.")}</p>
      ${lockCard()}`;
  }

  // ---------------------------------------------------------------- dialogs
  function findLine(id) { return plan().lines.find((l) => l.id === id); }
  /** A record on the Balance page and the key of its amount: an account's balance, a pot's saved, a fund's value. */
  const record = (what, id) => {
    const [list, key] = { acct: [S.balance.accounts, 'amount'], pot: [S.balance.pots, 'saved'], fund: [S.balance.funds, 'amount'] }[what] || [[]];
    return [list.find((x) => x.id === id), key];
  };
  function dialogContent() {
    const d = ui.dialog, p = plan(), s = settings();
    switch (d.type) {
      case 'backup-failed':
        return { title: T("Couldn't back up"), sub: T('Google Drive'), body: `<p class="dlg-text">${esc(d.text)}</p><div class="actions"><button class="btn" data-act="quick-settings">${T('Backup settings')}</button>${closeBtn(T('OK'))}</div>` };
      case 'backup-auto': {
        const st = backupState();
        if (!st) return null;
        return { title: T('Automatic backups'), sub: T('Google Drive'), body: `
          ${field(T('How often'), seg(FREQ.map(([v, l]) => ({ val: v, label: T(l) })), st.frequency, 'data-act="backup-freq"'))}
          ${field(T('Network'), seg([{ val: 'wifi', label: T('Wi-Fi only') }, { val: 'any', label: T('Any network') }], st.wifiOnly ? 'wifi' : 'any', 'data-act="backup-net"'))}
          <p class="dnote">${T('Wi-Fi only never uses mobile data. Off backs up only when you tap the round button at the top of a page.')}</p>
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'restore-from':
        return { title: T('Restore'), sub: T('Google Drive or a file'), body: `<p class="dlg-text">${T('Restoring a backup replaces what is on this phone.')}</p>
          <div class="actions"><button class="btn" data-act="restore-drive">${T('From Google Drive')}</button><button class="btn" data-act="restore-file">${T('From a file')}</button></div>
          <div class="actions"><button class="btn" data-act="close">${T('Cancel')}</button></div>` };
      case 'payday': {
        const nx = nextPayday(), cur = s.payday;
        const days = Array.from({ length: 31 }, (_, i) => i + 1).map((n) => `<button type="button" data-act="payday-day" data-val="${n}" aria-pressed="${n === cur}">${n}</button>`).join('');
        return { title: T('Payday'), sub: T('Day of the month'), body: `<div class="day-grid group" role="group" aria-label="${T('Day of the month')}">${days}</div>
          ${field(T('If it falls on a weekend'), seg(SHIFT.map(([v, , short]) => ({ val: v, label: T(short) })), s.shift || 'before', 'data-act="shift"'))}
          <p class="dnote">${T('Next payday: {d}.', { d: esc(longDate(nx.date)) })}${nx.why ? ' ' + nx.why : ''}</p>
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'message':
        return { title: d.title, sub: d.sub || '', body: `<p class="dlg-text">${d.text}</p><div class="actions">${closeBtn(T('OK'))}</div>` };
      case 'confirm':
        return { title: d.title, sub: d.sub || '', body: `<p class="dlg-text">${d.text}</p><div class="actions"><button class="btn" data-act="close">${T('Cancel')}</button><button class="btn lit" data-act="${d.go}">${d.goLabel}</button></div>` };

      case 'line': {
        const l = findLine(d.id);
        if (!l) return null;
        const c = M.computePlan(p, s), m = shownMonth(p);
        const kinds = [{ val: 'fixed', label: T('Amount') }, { val: 'weekly', label: T('Weekly') }, { val: 'link', label: T('Same as') }];
        let body = field(T('Name'), textWell(`data-bind="line-name" data-id="${esc(l.id)}"`, l.name, T('What it is')));
        body += field(T('Kind'), seg(kinds, l.kind, `data-act="line-kind" data-id="${esc(l.id)}"`));
        if (l.kind === 'fixed') {
          const v = l.v || [];
          const on = `data-id="${esc(l.id)}"`, none = d.by == null, off = !(d.by > 0);
          // one amount for all twelve: = puts it in each month, − and + take it away or add it; the months below, three across
          body += `<div class="field"><span class="lbl">${T('Put in, take away or add, in all 12')}</span><div class="field-row">
              <div class="field" style="margin-top:0">${moneyWell(`data-bind="line-by" ${on}`, d.by, null, T('Amount'))}</div>
              ${roundBtn(`data-act="line-fill" ${on}`, 'equal', T('Put it in every month'), none)}
              ${roundBtn(`data-act="line-by" ${on} data-d="-1"`, 'minus', T('Take it away from every month'), off)}
              ${roundBtn(`data-act="line-by" ${on} data-d="1"`, 'plus', T('Add it to every month'), off)}</div></div>
            ${d.byDone ? `<div class="by-done" data-key="by-done"><p>${d.byDone.text}</p><button class="btn" data-act="line-by-undo" ${on}>${T('Undo')}</button></div>` : ''}
            <div class="mgrid">${Array.from({ length: 12 }, (_, i) => `<label class="well money mcell"><span class="mname">${esc(monthName(i))} <span>· ${I.n(c.weeks[i], 'wk')}</span></span><input inputmode="decimal" autocomplete="off" data-money data-bind="line-v" ${on} data-m="${i}" value="${esc(shown(v[i]))}" placeholder="0" aria-label="${esc(monthName(i, 'long'))}"></label>`).join('')}</div>`;
        } else if (l.kind === 'weekly') {
          const w = c.weeks[m], val = c.values[l.id][m];
          body += field(T('Each time'), moneyWell(`data-bind="line-price" data-id="${esc(l.id)}"`, l.price));
          body += `<div class="field"><span class="lbl">${T('Times a week')}</span><div class="card stepper inset"><div class="words"><div class="name">${I.n(l.times, 'time')}</div></div>
            <span class="count" data-of="times">${l.times}</span>${stepBtn('line-times', -1, 0, 14, T('Once less'), l.times <= 0)}${stepBtn('line-times', 1, 0, 14, T('Once more'), l.times >= 14)}</div></div>`;
          body += field(T('Round up'), seg([{ val: 'no', label: T('As it comes') }, { val: 'yes', label: T('To the thousand') }], l.round ? 'yes' : 'no', `data-act="line-round" data-id="${esc(l.id)}"`));
          body += `<div class="result"><span class="math">${esc(monthName(m, 'long'))}: ${l.times} × ${money(l.price)} × ${I.n(w, 'week')}${l.round ? T(', rounded up') : ''}</span><span class="fig">${num(val)}</span></div>`;
          body += field(T('Note'), textWell(`data-bind="line-note" data-id="${esc(l.id)}"`, l.note || '', T('Public transport and a car ride…')));
        } else {
          const others = p.lines.filter((x) => x.id !== l.id && x.kind !== 'link');
          body += `<div class="field"><span class="lbl">${T('The same as')}</span><div class="card list inset">${others.map((x) =>
            `<button class="row" data-act="line-link" data-id="${esc(l.id)}" data-to="${esc(x.id)}"><span class="words"><span class="name">${esc(x.name)}</span><span class="detail">${T(groupName[x.group])}</span></span>${x.id === l.link ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('')}</div></div>`;
        }
        if (l.group === 'income') body += field(T('Salary'), flip(T('Counts as salary'), l.salary, `data-act="line-salary" data-id="${esc(l.id)}"`));
        if (l.group === 'expense') {
          const on = S.spending.tracked.some((t) => M.sameName(t, l.name));
          body += field(T('Spending'), seg([{ val: 'no', label: T('A bill') }, { val: 'yes', label: T('Track a budget') }], on ? 'yes' : 'no', `data-act="line-track" data-id="${esc(l.id)}"`));
          if (!on) {
            const every = M.billEvery(l);
            body += field(T('Paid'), seg([{ val: 1, label: T('Monthly') }, { val: 2, label: T('Every 2 months') }, { val: 3, label: T('Every 3 months') }], every, `data-act="line-every" data-id="${esc(l.id)}"`));
            if (every > 1) {
              const opts = Array.from({ length: every }, (_, k) => ({ val: k, label: [0, 1, 2].map((j) => esc(monthName(k + j * every))).join(', ') + '…' }));
              body += field(T('Paid in'), seg(opts, M.billDue(l), `data-act="line-due" data-id="${esc(l.id)}"`));
              body += `<p class="dnote">${T('The planner keeps its amount every month. Between payments that amount is set aside on the Balance page; in the month it is paid, the months since the last payment come together to tick off once.')}</p>`;
            }
          }
        }
        body += field(T('Section'), seg(M.GROUPS.map((g) => ({ val: g, label: T(groupName[g]) })), l.group, `data-act="line-group" data-id="${esc(l.id)}"`));
        body += `<div class="actions">${roundBtn(`data-act="line-up" data-id="${esc(l.id)}"`, 'arrow', T('Move up'))}${roundBtn(`data-act="line-delete" data-id="${esc(l.id)}"`, 'trash', T('Delete this line'))}${closeBtn()}</div>`;
        const yearTotal = c.values[l.id].reduce((a, b) => a + b, 0);
        return { title: l.name || T('New line'), sub: `${T(groupName[l.group])} · ${T('{v} in {y}', { v: money(yearTotal), y: p.year })}`, body, focus: d.isNew ? '[data-bind="line-name"]' : null };
      }

      case 'new-year': {
        const years = S.plans.map((x) => x.year);
        const taken = years.includes(d.year);
        const from = [{ id: '', name: T('The usual lines, empty') }].concat(S.plans.slice().reverse().map((x) => ({ id: x.id, name: T('A copy of {y}', { y: x.year }) })));
        return {
          title: T('New planner'), sub: T('One planner a year; add as many as you like'),
          body: `<div class="card stepper inset"><div class="words"><div class="name">${T('Year')}</div><div class="detail">${taken ? T('There is a planner for this year already') : T('Its months start on payday')}</div></div>
              <span class="count" data-of="year">${d.year}</span>${stepBtn('new-year', -1, 1990, 2200, T('A year earlier'))}${stepBtn('new-year', 1, 1990, 2200, T('A year later'))}</div>
            <div class="field"><span class="lbl">${T('Start from')}</span><div class="card list inset">${from.map((x) =>
              `<button class="row" data-act="new-from" data-id="${esc(x.id)}"><span class="words"><span class="name">${esc(x.name)}</span></span>${x.id === d.from ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('')}</div></div>
            <p class="dnote">${T('A copy keeps every line and amount; weekly lines follow the new year\'s weeks.')}</p>
            <div class="actions"><button class="btn" data-act="close">${T('Cancel')}</button><button class="btn lit" data-act="new-create"${taken ? ' disabled' : ''}>${T('Create')}</button></div>`,
        };
      }

      case 'year': {
        const c = M.computePlan(p, s);
        return {
          title: String(p.year), sub: T('{n} lines · left over {v} in the year', { n: p.lines.length, v: money(c.total.surplus) }),
          body: `<div class="card stepper inset"><div class="words"><div class="name">${T('Year')}</div><div class="detail">${T('Move this planner to another year')}</div></div>
              <span class="count" data-of="plan-year">${p.year}</span>${stepBtn('plan-year', -1, 1990, 2200, T('A year earlier'))}${stepBtn('plan-year', 1, 1990, 2200, T('A year later'))}</div>
            <div class="actions"><button class="btn" data-act="plan-copy">${T('Copy to {y}', { y: nextFreeYear(p.year) })}</button></div>
            <div class="actions">${roundBtn('data-act="plan-delete"', 'trash', T('Delete this planner'), S.plans.length < 2)}${closeBtn()}</div>`,
        };
      }

      case 'weeks': {
        const m = shownMonth(p), per = M.period(p.year, m, s), w = M.weeks(p.year, m, s);
        return {
          title: T('Weeks in {m}', { m: monthName(m, 'long') }), sub: esc(range(per)),
          body: `<p class="dlg-text">${T('{m} runs from its payday, {a}, to the next one, {b}. It has {n}: the Sundays in between, as the workbook counted them. Weekly lines multiply by this.', { m: esc(monthName(m, 'long')), a: esc(longDate(per.start)), b: esc(longDate(per.next)), n: I.n(w, 'week') })}</p>
            <p class="dlg-text" style="margin-top:12px">${T('Payday is the {d}; on a weekend it moves as set in Settings.', { d: s.payday })}</p><div class="actions">${closeBtn(T('OK'))}</div>`,
        };
      }

      case 'free': {
        const b = M.computeBalance(S.data, today()), sp = b.spending, nx = b.next;
        const cur = monthName(sp.period.month, 'long'), after = monthName(M.keyPeriod(b.nextKey).month, 'long'), before = monthName(M.keyPeriod(b.prevKey).month, 'long');
        const from = b.accounts.filter((a) => a.kind === 'spending').map((a) => esc(a.name)).concat(b.accounts.filter((a) => a.kind === 'credit' && a.amount).map((a) => '− ' + esc(a.name)));
        const row = (name, v, detail, cls) => `<div class="ledger-row${cls ? ' ' + cls : ''}"><span class="words"><span class="name">${name}</span>${detail ? `<span class="detail">${detail}</span>` : ''}</span><span class="fig${cls && v < 0 ? ' short' : ''}">${num(v)}</span></div>`;
        // what a pay period still needs, named by its month when two are counted
        const needs = (x, m) => row(T('Left in the budgets'), -x.left, nx ? esc(m) : '')
          + row(T('Bills to pay'), -x.unpaid, [nx ? esc(m) : '', x.aside > 0 ? T('{v} set aside', { v: money(x.aside) }) : ''].filter(Boolean).join(' · '));
        return {
          title: T('Free to use'), sub: T('Until {d}', { d: esc(longDate(b.until)) }),
          body: field(T('Pay periods'), seg([{ val: 'now', label: T('Only {m}', { m: esc(cur) }) }, { val: 'next', label: T('With {m}', { m: esc(after) }) }], nx ? 'next' : 'now', 'data-act="free-next"'))
            + `<p class="dnote" style="padding-bottom:16px">${T("Paid early? Count {m}'s budgets and bills too, so the early pay doesn't show as free. On its payday, {d}, it goes back to one pay period.", { m: esc(after), d: esc(longDate(sp.period.next)) })}</p>
            <div class="ledger">
              ${row(T('In your accounts'), b.everyday, from.join(' · '))}
              ${row(T('Saved in the pots'), -b.potsSaved)}
              ${row(T('You have to spend'), b.spendable, '', 'total')}
              ${b.prev ? row(T('Still to pay from {m}', { m: esc(before) }), -b.prev.unpaid, b.prev.bills.map((x) => esc(x.name)).join(' · ')) : ''}
              ${needs(sp, cur)}${nx ? needs(nx, after) : ''}
              ${row(T('Free to use'), b.free, '', 'total')}
            </div>
            ${b.prev ? `<p class="dnote" style="padding-bottom:8px">${T("{m}'s bills count until they're ticked off: pick {m} on Spending to tick them.", { m: esc(before) })}</p>` : ''}
            <p class="dnote">${T('Savings accounts and investments stay out of it: what is in them is not for spending.')}</p><div class="actions">${closeBtn(T('OK'))}</div>`,
        };
      }

      case 'capacity': {
        const c = M.computePlan(p, s), m = shownMonth(p), mo = c.months[m];
        return {
          title: T('Debt capacity'), sub: esc(monthName(m, 'long')),
          body: `<p class="dlg-text">${T('What is left of the salary after expenses, times this share: how much a month a new loan could take.')}</p>
            ${field(T('Share of what is left'), `<label class="well money"><span class="code">%</span><input inputmode="decimal" autocomplete="off" data-bind="capacity" value="${esc(+(s.capacity * 100).toFixed(2))}" placeholder="35"></label>`)}
            <div class="result"><span class="math">(${money(mo.salary)} − ${money(mo.expense)}) × ${pct(s.capacity)}</span><span class="fig">${num(mo.capacity)}</span></div>
            <p class="dnote">${T('{p} of the salary. The salary is the income line marked Salary.', { p: pct(mo.capacityPct) })}</p><div class="actions">${closeBtn(T('OK'))}</div>`,
        };
      }

      case 'envelope': {
        const key = ui.periodKey || nowKey(), sp = M.computeSpending(S.data, key), e = sp.envelopes.find((x) => M.sameName(x.name, d.name));
        if (!e) return null;
        const rows = e.entries.slice().reverse().map((x) => `<button class="row" data-act="open" data-dlg="entry" data-id="${esc(x.id)}"><span class="words"><span class="name">${esc(x.note || T('Expense'))}</span><span class="detail">${x.date ? esc(longDate(fromIso(x.date))) : T('No date')}</span></span><span class="value">${num(x.amount)}</span></button>`).join('');
        return {
          title: e.name, sub: T('{spent} of {budget} · {left} left', { spent: money(e.spent), budget: money(e.budget), left: money(e.left) }),
          body: `<div class="field-row"><div class="field"><span class="lbl">${T('Budget this period')}</span>${moneyWell(`data-bind="budget" data-name="${esc(e.name)}"`, e.own ? e.budget : null, null, shown(e.planned || 0))}</div>
              ${e.own ? `<button class="btn" data-act="budget-plan" data-name="${esc(e.name)}">${T('Plan\'s')}</button>` : ''}</div>
            <p class="dnote">${e.planned != null ? T('The planner has {v} for this month.', { v: money(e.planned) }) : T('This expense is not in the planner for this year.')}</p>
            <div class="field"><span class="lbl">${T('Expenses')}</span><div class="card list inset">${rows || `<div class="row"><span class="words"><span class="detail">${T('Nothing spent yet')}</span></span></div>`}
              <button class="row add" data-act="new-entry" data-name="${esc(e.name)}">${icon('plus', { cls: 'plus' })}<span class="words"><span class="name">${T('Add expense')}</span></span></button></div></div>
            <div class="actions"><button class="btn" data-act="untrack" data-name="${esc(e.name)}">${T('Stop tracking')}</button>${closeBtn()}</div>`,
        };
      }

      case 'entry': {
        const rec = S.period(ui.periodKey || nowKey()), e = rec.entries.find((x) => x.id === d.id);
        if (!e) return null;
        const names = S.spending.tracked;
        return {
          title: d.isNew ? T('New expense') : T('Expense'), sub: esc(e.envelope),
          body: field(T('Amount'), moneyWell(`data-bind="entry-amount" data-id="${esc(e.id)}"`, e.amount || null, null)) +
            field(T('For'), `<div class="card list inset scrolls">${names.map((n) =>
              `<button class="row" data-act="entry-env" data-id="${esc(e.id)}" data-name="${esc(n)}"><span class="words"><span class="name">${esc(n)}</span></span>${M.sameName(n, e.envelope) ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('')}</div>`) +
            field(T('What'), textWell(`data-bind="entry-note" data-id="${esc(e.id)}"`, e.note, T('Lunch, a taxi…'))) +
            field(T('Day'), `<input class="well text" type="date" data-bind="entry-date" data-id="${esc(e.id)}" value="${esc(e.date || '')}">`) +
            `<div class="actions">${roundBtn(`data-act="entry-delete" data-id="${esc(e.id)}"`, 'trash', T('Delete this expense'))}${closeBtn()}</div>`,
          focus: d.isNew ? '[data-bind="entry-amount"]' : null,
        };
      }

      case 'track': {
        const year = (M.keyPeriod(ui.periodKey || nowKey()) || {}).year, pl = M.planFor(S.data, year);
        const lines = pl ? pl.lines.filter((l) => l.group === 'expense' && !S.spending.tracked.some((t) => M.sameName(t, l.name))) : [];
        return {
          title: T('Track an expense'), sub: T('Its budget comes from the {y} planner', { y: year }),
          body: `<div class="card list inset">${lines.map((l) =>
            `<button class="row" data-act="track" data-name="${esc(l.name)}"><span class="words"><span class="name">${esc(l.name)}</span></span>${icon('plus', { cls: 'chev' })}</button>`).join('') || `<div class="row"><span class="words"><span class="detail">${T('Every expense in the planner is tracked already.')}</span></span></div>`}</div>
            <div class="actions">${closeBtn()}</div>`,
        };
      }

      case 'account': {
        const a = S.balance.accounts.find((x) => x.id === d.id);
        if (!a) return null;
        const kinds = [['spending', 'To spend'], ['savings', 'Savings'], ['credit', 'Card debt'], ['investment', 'Invested']];
        const what = { spending: 'Counts in what you have.', savings: 'Counts in what you have, and as saved.', credit: 'What you owe on it comes off what you have.', investment: "Kept apart: it isn't counted in what you have, but a savings pot can count on it." };
        return {
          title: a.name || T('New account'), sub: T(kindName[a.kind]),
          body: field(T('Name'), textWell(`data-bind="acct-name" data-id="${esc(a.id)}"`, a.name, T('Debit card, cash…'))) +
            field(a.kind === 'credit' ? T('Owed') : T('Balance'), moneyWell(`data-bind="acct-amount" data-id="${esc(a.id)}"`, a.amount)) +
            byRow(T('Take away or add'), 'rec-by', `data-what="acct" data-id="${esc(a.id)}"`, d, T('Take it away'), T('Add it')) +
            field(T('Kind'), seg(kinds.map(([v, l]) => ({ val: v, label: T(l) })), a.kind, `data-act="acct-kind" data-id="${esc(a.id)}"`)) +
            `<p class="dnote">${T(what[a.kind])}</p><div class="actions">${roundBtn(`data-act="acct-delete" data-id="${esc(a.id)}"`, 'trash', T('Delete this account'))}${closeBtn()}</div>`,
          focus: d.isNew ? '[data-bind="acct-name"]' : null,
        };
      }

      case 'pot': {
        const b = M.computeBalance(S.data, today()), pc = b.pots.find((x) => x.id === d.id), pot = S.balance.pots.find((x) => x.id === d.id);
        if (!pot || !pc) return null;
        const pl = M.planFor(S.data, today().getFullYear());
        const lines = pl ? pl.lines.filter((l) => l.group === 'saving') : [];
        const extraName = (x) => x.kind === 'account' ? (b.accounts.find((a) => a.id === x.ref) || {}).name || '?' : x.kind === 'fund' ? (b.funds.find((f) => f.id === x.ref) || {}).name || '?' : x.kind === 'salary' ? T('The latest salary') : (x.name || T('An amount'));
        const extras = pc.extras.map((x, i) => `<div class="row"><span class="words"><span class="name">${esc(extraName(x))}</span><span class="detail">${x.kind === 'amount' ? '' : T({ account: 'Account', fund: 'Fund', salary: 'From the salary history' }[x.kind])}</span></span><span class="value">${money(x.value)}</span>${roundBtn(`data-act="extra-delete" data-id="${esc(pot.id)}" data-i="${i}"`, 'close', T('Remove'))}</div>`).join('');
        return {
          title: pot.name || T('New savings pot'), sub: T('By December: {v}', { v: money(pc.estimate) }),
          body: field(T('Name'), textWell(`data-bind="pot-name" data-id="${esc(pot.id)}"`, pot.name, T('Mortgage, a trip…'))) +
            field(T('Saved'), moneyWell(`data-bind="pot-saved" data-id="${esc(pot.id)}"`, pot.saved)) +
            byRow(T('Take away or add'), 'rec-by', `data-what="pot" data-id="${esc(pot.id)}"`, d, T('Take it away'), T('Add it')) +
            `<div class="field"><span class="lbl">${T('Fed by the planner line')}</span><div class="card list inset">${[{ name: '' }].concat(lines).map((l) =>
              `<button class="row" data-act="pot-line" data-id="${esc(pot.id)}" data-name="${esc(l.name)}"><span class="words"><span class="name">${l.name ? esc(l.name) : T('None')}</span></span>${M.sameName(l.name, pot.line) ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('')}</div></div>
            <div class="field"><span class="lbl">${T('Also counts on')}</span><div class="card list inset">${extras}
              <button class="row add" data-act="open" data-dlg="extra" data-id="${esc(pot.id)}">${icon('plus', { cls: 'plus' })}<span class="words"><span class="name">${T('Add')}</span></span></button></div></div>
            <div class="result"><span class="math">${T('{saved} saved + {extras} + {toCome} still to come from the planner this year', { saved: money(pc.saved), extras: money(pc.extras.reduce((a, x) => a + x.value, 0)), toCome: money(pc.toCome) })}</span><span class="fig">${num(pc.estimate)}</span></div>
            <div class="actions">${roundBtn(`data-act="pot-delete" data-id="${esc(pot.id)}"`, 'trash', T('Delete this pot'))}${closeBtn()}</div>`,
          focus: d.isNew ? '[data-bind="pot-name"]' : null,
        };
      }

      case 'extra': {
        const b = S.balance;
        const opts = b.accounts.map((a) => ({ kind: 'account', ref: a.id, name: a.name, detail: T('Account') }))
          .concat(b.funds.map((f) => ({ kind: 'fund', ref: f.id, name: f.name, detail: T('Fund') })))
          .concat([{ kind: 'salary', name: T('The latest salary'), detail: T('From the salary history') }, { kind: 'amount', name: T('An amount'), detail: T('Typed in') }]);
        return {
          title: T('Also counts on'), sub: T('Added to the pot\'s year-end estimate'),
          body: `<div class="card list inset">${opts.map((o) =>
            `<button class="row" data-act="extra-add" data-id="${esc(d.id)}" data-kind="${o.kind}" data-ref="${esc(o.ref || '')}"><span class="words"><span class="name">${esc(o.name)}</span><span class="detail">${o.detail}</span></span>${icon('plus', { cls: 'chev' })}</button>`).join('')}</div>
            <div class="actions">${closeBtn(T('Cancel'))}</div>`,
        };
      }

      case 'extra-amount': {
        const pot = S.balance.pots.find((x) => x.id === d.id), x = pot && pot.extras[d.i];
        if (!x) return null;
        return {
          title: T('An amount'), sub: esc(pot.name),
          body: field(T('Name'), textWell(`data-bind="extra-name" data-id="${esc(pot.id)}" data-i="${d.i}"`, x.name || '', T('A bonus…'))) +
            field(T('Amount'), moneyWell(`data-bind="extra-amount" data-id="${esc(pot.id)}" data-i="${d.i}"`, x.amount, null)) + `<div class="actions">${closeBtn()}</div>`,
          focus: '[data-bind="extra-name"]',
        };
      }

      case 'fund': {
        const f = S.balance.funds.find((x) => x.id === d.id);
        if (!f) return null;
        return {
          title: f.name || T('New fund'), sub: T(fundKind[f.kind]),
          body: field(T('Name'), textWell(`data-bind="fund-name" data-id="${esc(f.id)}"`, f.name, T('Pension fund…'))) +
            field(T('Value'), moneyWell(`data-bind="fund-amount" data-id="${esc(f.id)}"`, f.amount, null)) +
            byRow(T('Take away or add'), 'rec-by', `data-what="fund" data-id="${esc(f.id)}"`, d, T('Take it away'), T('Add it')) +
            field(T('Kind'), seg([{ val: 'pension', label: T('Pension') }, { val: 'severance', label: T('Severance') }, { val: 'other', label: T('Other') }], f.kind, `data-act="fund-kind" data-id="${esc(f.id)}"`)) +
            `<div class="actions">${roundBtn(`data-act="fund-delete" data-id="${esc(f.id)}"`, 'trash', T('Delete this fund'))}${closeBtn()}</div>`,
          focus: d.isNew ? '[data-bind="fund-name"]' : null,
        };
      }

      case 'salary': {
        const r = S.balance.salaries.find((x) => x.id === d.id);
        if (!r) return null;
        const hist = M.salaryHistory(S.balance.salaries), h = hist.find((x) => x.id === r.id);
        return {
          title: r.company || T('New salary'), sub: h && h.rise != null ? T('{p} on the one before', { p: `${h.rise >= 0 ? '+' : ''}${(h.rise * 100).toFixed(1)}%` }) : '',
          body: field(T('Company'), textWell(`data-bind="sal-company" data-id="${esc(r.id)}"`, r.company, T('Where'))) +
            field(T('Since'), `<input class="well text" type="date" data-bind="sal-date" data-id="${esc(r.id)}" value="${esc(r.date || '')}">`) +
            field(T('Kind'), seg([{ val: 'no', label: T('Actual') }, { val: 'yes', label: T('Estimate') }], r.est ? 'yes' : 'no', `data-act="sal-est" data-id="${esc(r.id)}"`)) +
            (r.est ? field(T('Rise on the one before'), `<label class="well money"><span class="code">%</span><input inputmode="decimal" autocomplete="off" data-bind="sal-growth" data-id="${esc(r.id)}" value="${esc(+(r.growth * 100).toFixed(2))}" placeholder="10"></label>`) +
              `<div class="result"><span class="math">${T('Estimated')}</span><span class="fig">${num(h ? h.amount : 0)}</span></div>`
              : field(T('Monthly salary'), moneyWell(`data-bind="sal-amount" data-id="${esc(r.id)}"`, r.amount, null))) +
            `<div class="actions">${roundBtn(`data-act="sal-delete" data-id="${esc(r.id)}"`, 'trash', T('Delete'))}${closeBtn()}</div>`,
          focus: d.isNew ? '[data-bind="sal-company"]' : null,
        };
      }

      case 'restore': {
        const info = d.info;
        const when = info.exported ? new Date(info.exported) : info.updated ? new Date(info.updated) : null;
        return {
          title: T('Restore this backup?'), sub: d.source === 'drive' ? T('From Google Drive') : esc(d.name || ''),
          body: `<p class="dlg-text">${T('It replaces everything on this phone with the backup: {plans}.', { plans: info.plans.length ? T('planners for {y}', { y: info.plans.join(', ') }) : T('no planners') })}${when && isFinite(when) ? ' ' + T('Made {when}.', { when: esc(when.toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })) }) : ''}</p>
            <div class="actions"><button class="btn" data-act="close">${T('Cancel')}</button><button class="btn lit" data-act="restore-go">${T('Restore')}</button></div>`,
        };
      }
    }
    return null;
  }
  const nextFreeYear = (y) => { let n = y + 1; while (S.plans.some((p) => p.year === n)) n++; return n; };

  // ---------------------------------------------------------------- drawing
  function render() {
    morph($('#page-planner'), renderPlanner());
    morph($('#page-spending'), renderSpending());
    morph($('#page-balance'), renderBalance());
    morph($('#page-settings'), renderSettings());
    for (const t of tabOrder) $('#page-' + t).hidden = ui.tab !== t;
    renderTabs();
    renderPill();
    renderDialog();
    fitSwitches();
    rollChanged();
    window.Light.place(); // the living pictures go to the page that shows (js/light.js)
  }
  function renderTabs() {
    const late = backupLate(backupState());
    morph($('#tabbar'), `<div class="tabbar-inner">${tabs.map(([id, name, ic]) =>
      `<button role="tab" class="tab-${id}" data-act="tab" data-tab="${id}" aria-selected="${ui.tab === id}" aria-controls="page-${id}">${icon(ic, { on: ui.tab === id })}<span>${T(name)}</span>${id === 'settings' && late ? '<i class="dot-tab" aria-hidden="true"></i>' : ''}</button>`).join('')}<span class="glide" data-key="glide" aria-hidden="true"></span></div>`);
  }
  function renderPill() {
    let html = '';
    if (!ui.dialog && ui.tab === 'spending' && S.spending.tracked.length) html = `<button class="pill float-pill" data-act="new-entry">${T('Add expense')}</button>`;
    const had = $('#pill-slot .pill');
    morph($('#pill-slot'), html);
    // it grows out from its centre as it appears (with the page, or as a dialog over it closes)
    if (html && !had) MO.spread($('#pill-slot .pill'), 260, 480);
  }
  function renderDialog() {
    const layer = $('#layer');
    const c = ui.dialog && dialogContent();
    if (!c) {
      if (!layer.hidden) { layer.hidden = true; document.body.style.overflow = ''; if (ui.opener && document.contains(ui.opener)) ui.opener.focus({ preventScroll: true }); }
      ui.dialog = null;
      return;
    }
    const opening = layer.hidden, kind = ui.dialog.type + ':' + (ui.dialog.id || ui.dialog.name || '');
    const swapped = !opening && layer.dataset.kind !== kind;
    layer.dataset.kind = kind;
    $('#dlg-title').textContent = c.title;
    $('#dlg-sub').innerHTML = c.sub || '';
    if (swapped) $('#dlg-body').innerHTML = '';
    morph($('#dlg-body'), c.body);
    if (opening) {
      layer.hidden = false;
      document.body.style.overflow = 'hidden';
    }
    fitMonths(); fitLists(); // once shown: a hidden box measures nothing
    if (opening || swapped) {
      const box = $('.dialog', layer);
      box.scrollTop = 0;
      MO.pageIn(box);
      countIn(box, 120, 720, null, true);
      MO.wipe($('#dlg-title', layer), 40, 520);
      const parts = $$('#dlg-body > *', layer);
      MO.cascade(parts, 90, Math.min(50, 300 / Math.max(1, parts.length)), 380);
      MO.spread($('#dlg-body .actions .btn.lit', layer), 320, 420); // a pill: from a dot, as the floating one
      const first = c.focus && $(c.focus, layer);
      requestAnimationFrame(() => (first || box).focus({ preventScroll: true }));
    }
  }

  /** The twelve month boxes of a line at one size: the largest of the type sizes that lets every amount show whole. */
  function fitMonths() {
    const els = $$('#layer .mcell input');
    if (!els.length) return;
    for (const e of els) e.style.fontSize = '';
    for (const size of [14, 12, 11]) if (els.some((e) => e.scrollWidth > e.clientWidth)) for (const e of els) e.style.fontSize = size + 'px';
  }
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { fitMonths(); fitSwitches(); });

  // ---------------------------------------------------------------- motion
  const fmt = (v) => money(v);
  /** What a figure says, also while its digits roll. */
  const says = (el) => (el ? (el.rolls != null ? el.rolls : el.textContent) : '');
  // figures land this much before what moves beside them, so their last digit is never seen to change after it has stopped
  const EARLY = 40;
  /** Pieces starting one after another, `step` apart, that all land together at Motion.SETTLED (1.2 s after the tap). */
  const together = (delay, step) => (i) => MO.SETTLED - delay - i * step;
  /** `part`: only that part of the page (what a new pay period changes; what is free to use stays as it is). */
  function arrive(tab, part) {
    const page = $('#page-' + tab + (part ? ' ' + part : ''));
    countIn(page, 300, MO.SETTLED);
    assemble(page);
    if (tab === 'planner') growColumns(page);
    lightBars(page, 380, MO.SETTLED);
    salarySeen(tab, page, 380, MO.SETTLED);
  }
  function salarySeen(tab, page, delay, end) {
    const panel = tab === 'balance' && $('.bal-panel', page);
    if (panel) whenSeen($('.sal', panel), (now) => salaryIn(panel, now ? delay : 0, now ? end : end - delay));
  }
  /*
   * After the vault the page is made of its grain (js/lock.js), and what moves on it comes as the grain rests: the grain
   * leaves the amounts, the columns, the bars and the salary's line out, and they roll, grow and draw themselves in then.
   */
  const FILLED = 900; // ms after the grain rests, all of it lands
  const parts = {
    without: () => (ui.dialog ? '' : '.page :is([data-n], .ypct, .ystack, .ylight, .free-run i, .track span, .bal-split, .sweep, .sal [data-at]) { visibility: hidden !important; }'),
    fill() {
      if (ui.dialog) return;
      const page = $('#page-' + ui.tab);
      countIn(page, 0, FILLED);
      if (ui.tab === 'planner') growColumns(page, 0, FILLED);
      lightBars(page, 60, FILLED);
      salarySeen(ui.tab, page, 60, FILLED);
    },
  };
  /*
   * Every bar opens from the left (js/motion.js ignite): one after another
   * down the page. Those in view land together at `end`; the rest wait until they are scrolled to.
   */
  function lightBars(root, delay, end) {
    const thin = $$('.free-run i, .track span, .bal-split', root), gap = Math.min(40, 360 / Math.max(1, thin.length));
    const light = (box, els, wait, step) => whenSeen(box, (now) => (now ? MO.ignite(els, delay + wait, step, (i) => end - delay - wait - i * step) : MO.ignite(els, 0, step, (i) => 700 - i * step)));
    thin.forEach((s, i) => light(s.parentElement, [s], i * gap, 0));
  }
  /*
   * A chart that may be below the fold moves when it is seen: at once (`now`), if enough of it is in view, else held at
   * its first frame until a third of it has scrolled into view, and then without the wait it would have had after a tap.
   */
  const seen = new Map();
  /** How far below its resting place an element still shows, in px: a page or a section coming in is still rising when
   *  what is in view is decided (js/motion.js pageIn, rise). */
  function lift(el) {
    let y = 0;
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const tf = getComputedStyle(a).transform;
      if (tf && tf !== 'none') y += new DOMMatrixReadOnly(tf).m42;
    }
    return y;
  }
  function whenSeen(el, fn) {
    if (!el) return;
    if (seen.has(el)) { seen.get(el).disconnect(); seen.delete(el); }
    const r = el.getBoundingClientRect(), floor = floorY(), y = lift(el), shown = Math.min(r.bottom - y, floor) - Math.max(r.top - y, 0);
    if (!('IntersectionObserver' in window) || (r.height > 0 && shown >= Math.min(r.height * 0.3, 120))) { fn(true); return; }
    const go = MO.hold(() => fn(false));
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting && e.intersectionRatio >= 0.29)) return;
      io.disconnect(); seen.delete(el); go();
    }, { threshold: 0.3, rootMargin: `0px 0px -${Math.max(0, Math.round(window.innerHeight - floor))}px 0px` });
    io.observe(el);
    seen.set(el, io);
  }
  /** The salary chart: the salary picked rolls in as the line draws itself in, both landing at `end`. */
  function salaryIn(panel, delay, end) {
    const from = Math.max(0, delay - 80);
    MO.countUp($('.sal-head.on .bal-fig', panel), fmt, from, end - EARLY - from);
    MO.draw($('.sal svg', panel), delay, end);
  }
  /** A section of Balance (or a group of the planner) opening under the strip: it rises in, its bars light up
   *  and the salary chart draws itself in, done by 0.9 s. */
  function panelIn(panel) {
    if (!panel) return;
    MO.rise([panel], 0);
    const end = 900;
    lightBars(panel, 160, end);
    countIn(panel, 100, end);
    whenSeen($('.sal', panel), (now) => salaryIn(panel, now ? 160 : 0, now ? end : end - 160));
    // beside them, the section puts itself together: its label lights up, its rows in view
    // arrive one after another
    MO.light($$('.bal-sum .lbl', panel).filter(inView), 40);
    const rows = $$('.row', panel).filter(inView), rstep = Math.min(50, 300 / Math.max(1, rows.length - 1));
    MO.cascade(rows, 140, rstep, 380);
  }
  /*
   * The amounts that matter roll in digit by digit as a page, a section or a dialog comes in (`data-n`, see num): those
   * in view from `delay`, landing at `end`; those still below the fold held empty, each rolling in once half
   * of it has scrolled into view. The salary picked rolls in with its chart.
   */
  const heldFigs = new Map();
  let figIO = null;
  /** In a dialog (`all`), every amount rolls at once; on a page, the tab bar's top is the bottom of the view. */
  function countIn(root, delay, end, sel, all) {
    if (!root) return;
    const bar = $('#tabbar'), floor = bar && bar.getBoundingClientRect().height > 0 ? bar.getBoundingClientRect().top : window.innerHeight;
    if (!figIO && !all && 'IntersectionObserver' in window) {
      figIO = new IntersectionObserver((es) => {
        for (const e of es) {
          const go = heldFigs.get(e.target);
          if (!go || !e.isIntersecting || e.intersectionRatio < 0.49) continue;
          heldFigs.delete(e.target); figIO.unobserve(e.target); go();
        }
      }, { threshold: 0.5, rootMargin: `0px 0px -${Math.max(0, Math.round(window.innerHeight - floor))}px 0px` });
    }
    for (const el of $$(sel || '[data-n]', root)) {
      if (el.closest('.sal-heads') || !isFinite(+el.dataset.n)) continue;
      if (heldFigs.has(el)) { heldFigs.delete(el); figIO.unobserve(el); }
      const r = el.getBoundingClientRect();
      if (!(r.height > 0)) continue; // not shown
      if (all || !figIO || (r.top < floor && r.bottom > 0)) MO.countUp(el, fmt, delay, end - EARLY - delay);
      else { heldFigs.set(el, MO.hold(() => MO.countUp(el, fmt, 0, 700))); figIO.observe(el); }
    }
  }
  /** The year's columns grow from the bottom one after another, all landing together; the chosen month's share follows. */
  function growColumns(page, delay = 300, end = MO.SETTLED) {
    MO.grow($$('.ystack', page), delay, 30, (i) => end - delay - i * 30);
    for (const el of $$('.ypct', page)) MO.digits(el, says(el), '', end - 700, 700 - EARLY);
  }
  /** The bottom of what can be seen: the tab bar's top. */
  const floorY = () => { const bar = $('#tabbar'), r = bar && bar.getBoundingClientRect(); return r && r.height > 0 ? r.top : window.innerHeight; };
  function inView(el) { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < floorY() && r.bottom > 0; }
  /*
   * A page putting itself together beside the lights (js/motion.js, "a screen assembling itself"): its
   * small type lights up (the strips have no motion of their own: they rise with the page as the cards do), the
   * chart's key and months arrive one after another (the months with their columns), the figures that aren't amounts come into focus (an amount's digits roll in, countIn), the rows
   * and tiles in view arrive one after another. Done by SETTLED.
   */
  function assemble(page) {
    if (!page) return;
    MO.light($$('.ychart .lbl, .free .lbl, .last .lbl, .bal-sum .lbl, .sec-head .section', page).filter(inView), 200, 50);
    MO.cascade($$('.ykey span', page).filter(inView), 240, 50, 360);
    MO.cascade($$('.ymonths > span', page).filter(inView), 300, 30, 380);
    MO.focus($$('.free-fig, .bal-fig, .mfigs .fig, .tile-fig, .sec-sum', page).filter((el) => inView(el) && !el.matches('[data-n]') && !$('[data-n]', el)), 300, 560);
    const items = $$('.card .row, .tiles .tile', page).filter(inView), step = Math.min(55, 320 / Math.max(1, items.length - 1));
    MO.cascade(items, 380, step, 420);
  }
  /*
   * A figure that changes where it stands (a bill ticked, a switch moved, a dialog closed on a new amount) rolls from what
   * it showed to what it shows. Not while a dialog is open: the page behind it waits, and rolls once it closes. A page
   * or section coming in rolls from empty instead (countIn), which takes over from this.
   */
  const lastShown = new WeakMap();
  function rollChanged() {
    if (ui.dialog) return;
    for (const el of $$('.page:not([hidden]) [data-n]')) {
      const n = +el.dataset.n, was = lastShown.get(el);
      lastShown.set(el, n);
      if (was == null || was === n || !isFinite(n) || !isFinite(was)) continue;
      MO.countUp(el, fmt, 0, 600, was);
    }
  }
  function goTo(tab, from) {
    MO.pageIn($('#page-' + tab));
    const btn = $(`#tabbar [data-tab="${tab}"]`);
    if (btn && from !== tab) {
      const box = btn.getBoundingClientRect();
      MO.navigate($('#nav-sweep'), $('#tabbar .glide'), Math.max(0, tabOrder.indexOf(from)), tabOrder.indexOf(tab), tabOrder.length, (box.left + box.width / 2) / window.innerWidth);
    }
    arrive(tab);
  }

  // ---------------------------------------------------------------- changes
  function changed() { S.touch(); render(); }
  function openDialog(spec, opener) {
    ui.opener = opener || document.activeElement;
    ui.dialog = Object.assign({}, spec);
    render();
  }
  function closeDialog() {
    const d = ui.dialog;
    // a new thing left empty goes away again
    if (d && d.isNew) {
      if (d.type === 'line') { const l = findLine(d.id); if (l && !l.name.trim() && M.lineValues(plan(), l, new Array(12).fill(4)).every((v) => !v)) plan().lines = plan().lines.filter((x) => x !== l); }
      if (d.type === 'entry') { const rec = S.period(ui.periodKey || nowKey()); rec.entries = rec.entries.filter((e) => e.id !== d.id || e.amount); }
      if (d.type === 'account') S.balance.accounts = S.balance.accounts.filter((a) => a.id !== d.id || a.name.trim() || a.amount);
      if (d.type === 'pot') S.balance.pots = S.balance.pots.filter((a) => a.id !== d.id || a.name.trim() || a.saved);
      if (d.type === 'fund') S.balance.funds = S.balance.funds.filter((a) => a.id !== d.id || a.name.trim() || a.amount);
      if (d.type === 'salary') S.balance.salaries = S.balance.salaries.filter((a) => a.id !== d.id || a.company.trim() || a.amount);
    }
    ui.dialog = (d && d.back) || null; // back to the dialog this one was opened from, if any
    changed();
  }
  function stepKey(key, d, min, max) {
    const clamp = (v) => Math.max(min, Math.min(max, v));
    const dl = ui.dialog;
    if (key === 'line-times') { const l = findLine(dl.id); const n = clamp(l.times + d); if (n === l.times) return false; l.times = n; changed(); return true; }
    if (key === 'new-year') { dl.year = clamp(dl.year + d); render(); return true; }
    if (key === 'plan-year') {
      const p = plan(); let n = p.year + d;
      while (S.plans.some((x) => x.year === n && x !== p)) n += d;
      if (n < min || n > max) return false;
      p.year = n; S.plans.sort((a, b) => a.year - b.year); changed(); return true;
    }
    return false;
  }

  /** The moment a tap began (the finger touching, not the click on lifting), so motion is timed from it. */
  let touch = null;
  document.addEventListener('pointerdown', (e) => { touch = e.isPrimary ? { t: e.timeStamp, el: e.target } : null; }, true);
  function tappedAt(el, e) {
    const t = e && e.timeStamp > 0 ? e.timeStamp : performance.now();
    if (e && e.type === 'click' && touch && el.contains(touch.el) && t - touch.t >= 0 && t - touch.t <= 300) return touch.t;
    return t;
  }

  function pickFile() { $('#import-file').click(); }
  function exportFile() {
    const name = `Bóveda backup ${iso(today())}.json`, text = S.exportJSON();
    if (A() && A().save) { A().save(name, text); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function askRestore(text, source, name) {
    try {
      const info = S.peek(text);
      openDialog({ type: 'restore', text, source, name, info });
    } catch (err) {
      openDialog({ type: 'message', title: T("Couldn't restore"), sub: name || '', text: T("That isn't a Bóveda backup. Save one from Settings, or make one from the workbook with tools/import_workbook.py.") });
    }
  }

  function act(el, e) {
    const a = el.dataset.act, d = ui.dialog, tap = tappedAt(el, e), p = plan();
    const id = el.dataset.id;
    switch (a) {
      case 'tab': {
        const to = el.dataset.tab, from = ui.tab;
        if (d) ui.dialog = null;
        if (from === to) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        ui.scroll[from] = window.scrollY;
        ui.tab = to;
        render();
        window.scrollTo(0, ui.scroll[to] || 0);
        centreChips(false);
        MO.at(tap, () => goTo(to, from));
        return;
      }
      case 'bal-tab': {
        const to = el.dataset.tab;
        if (to === ui.balTab) return;
        ui.balTab = to;
        render();
        MO.at(tap, () => panelIn($('#page-balance .bal-panel')));
        return;
      }
      case 'plan-group': {
        const to = el.dataset.group;
        if (to === ui.planGroup) return;
        ui.planGroup = to;
        render();
        MO.at(tap, () => panelIn($('#page-planner .plan-panel')));
        return;
      }
      case 'close': closeDialog(); return;
      case 'open': {
        const dlg = el.dataset.dlg;
        if (dlg === 'new-year') return openDialog({ type: 'new-year', year: nextFreeYear(Math.max(...S.plans.map((x) => x.year))), from: S.plans[S.plans.length - 1].id }, el);
        if (dlg === 'envelope') return openDialog({ type: 'envelope', name: el.dataset.name }, el);
        return openDialog({ type: dlg, id }, el);
      }
      case 'hide-restore': ui.hideRestore = true; delete S.data.fresh; S.save(); render(); return;
      case 'open-plan': {
        if (id === p.id) return;
        S.open(id); ui.month = null;
        render(); centreChips(true);
        MO.at(tap, () => arrive('planner'));
        return;
      }
      case 'month': {
        const m = +el.dataset.m;
        if (m === shownMonth(p)) return;
        const used = says($('#page-planner .ypct'));
        ui.month = m;
        render(); centreChips(true);
        MO.at(tap, () => {
          // the amounts roll from the last month's to this one's by themselves (rollChanged); the share changes column
          const share = $('#page-planner .ypct');
          if (share) MO.digits(share, says(share), used, 0, 600, parseInt(says(share)) >= parseInt(used));
          MO.wipe($('#page-planner .mfigs .lbl'), 0, 460);
        });
        return;
      }
      case 'period': ui.periodKey = el.dataset.keyPeriod === nowKey() ? null : el.dataset.keyPeriod; render(); centreChips(true); MO.at(tap, () => arrive('spending', '.below')); return;
      case 'step': stepKey(el.dataset.key, +el.dataset.d, +el.dataset.min, +el.dataset.max); return;

      // ---- planners
      case 'new-from': d.from = id; render(); return;
      case 'new-create': {
        const made = S.addPlan(d.year, d.from || null);
        if (!made) return;
        ui.dialog = null; ui.month = null;
        render(); centreChips(true);
        MO.at(tap, () => arrive('planner'));
        return;
      }
      case 'plan-copy': {
        const y = nextFreeYear(p.year);
        S.addPlan(y, p.id); ui.dialog = null; ui.month = null; render(); centreChips(true); MO.at(tap, () => arrive('planner'));
        return;
      }
      case 'plan-delete': return openDialog({ type: 'confirm', title: T('Delete {y}?', { y: p.year }), text: T('Its lines and amounts go. Spending and balance stay.'), go: 'plan-delete-go', goLabel: T('Delete'), back: d }, el);
      case 'plan-delete-go': S.removePlan(p.id); ui.dialog = null; ui.month = null; changed(); return;

      // ---- lines
      case 'add-line': {
        const g = el.dataset.group;
        const l = { id: S.uid(), group: g, name: '', kind: 'fixed', v: new Array(12).fill(0) };
        const last = p.lines.map((x) => x.group).lastIndexOf(g);
        p.lines.splice(last < 0 ? p.lines.length : last + 1, 0, l);
        return openDialog({ type: 'line', id: l.id, isNew: true }, el);
      }
      case 'line-kind': {
        const l = findLine(id), k = el.dataset.val;
        if (l.kind === k) return;
        if (k === 'weekly' && l.price == null) Object.assign(l, { price: 0, times: 1, round: false });
        if (k === 'link' && !l.link) { const first = p.lines.find((x) => x.id !== l.id && x.kind !== 'link'); l.link = first ? first.id : null; }
        l.kind = k; changed(); return;
      }
      case 'line-fill': {
        const l = findLine(id), v = d.by;
        if (v == null) return;
        const before = Array.from({ length: 12 }, (_, i) => (l.v || [])[i] || 0);
        l.v = new Array(12).fill(v); delete l.f;
        d.byDone = { before, text: T('{v} in each month: {y} in {year}.', { v: money(v), y: money(v * 12), year: p.year }) };
        d.by = null; changed(); return;
      }
      // an amount taken away from every month of the line, or added to it; a month with less than that stops at 0
      case 'line-by': {
        const l = findLine(id), by = d.by, sign = +el.dataset.d;
        if (!(by > 0)) return;
        const before = Array.from({ length: 12 }, (_, i) => (l.v || [])[i] || 0);
        l.v = before.map((x) => Math.max(0, x + sign * by)); delete l.f;
        const moved = Math.abs(l.v.reduce((a, b) => a + b, 0) - before.reduce((a, b) => a + b, 0));
        const floored = sign < 0 ? before.filter((x) => x < by).length : 0;
        const said = { v: money(by), y: money(moved), year: p.year };
        d.byDone = { before, text: (sign > 0 ? T('{v} added to each month: {y} more in {year}.', said) : floored ? T('Up to {v} taken away from each month: {y} less in {year}.', said) : T('{v} taken away from each month: {y} less in {year}.', said))
          + (floored ? ' ' + T('{months} had less, so they stop at 0.', { months: I.n(floored, 'month') }) : '') };
        d.by = null;
        changed(); return;
      }
      case 'line-by-undo': {
        const l = findLine(id);
        if (!d.byDone) return;
        l.v = d.byDone.before.slice(); d.byDone = null; changed(); return;
      }
      case 'line-round': findLine(id).round = el.dataset.val === 'yes'; changed(); return;
      case 'line-every': {
        const l = findLine(id), n = +el.dataset.val;
        // at first, this pay period is one between payments and the next is paid in; Paid in changes which
        if (n > 1) { l.every = n; l.due = (nowPeriod().month + 1) % n; } else { delete l.every; delete l.due; }
        changed(); return;
      }
      case 'line-due': findLine(id).due = +el.dataset.val; changed(); return;
      case 'line-link': findLine(id).link = el.dataset.to; changed(); return;
      case 'line-salary': findLine(id).salary = el.dataset.val === 'yes' || undefined; changed(); return;
      case 'line-track': {
        const l = findLine(id), on = el.dataset.val === 'yes', t = S.spending.tracked;
        S.spending.tracked = on ? (t.some((x) => M.sameName(x, l.name)) ? t : t.concat([l.name])) : t.filter((x) => !M.sameName(x, l.name));
        changed(); return;
      }
      case 'line-group': findLine(id).group = el.dataset.val; ui.planGroup = el.dataset.val; changed(); return;
      case 'line-up': {
        const l = findLine(id), same = p.lines.filter((x) => x.group === l.group), i = same.indexOf(l);
        if (i <= 0) return;
        const j = p.lines.indexOf(same[i - 1]), k = p.lines.indexOf(l);
        p.lines.splice(k, 1); p.lines.splice(j, 0, l); changed(); return;
      }
      case 'line-delete': {
        p.lines = p.lines.filter((x) => x.id !== id);
        for (const x of p.lines) if (x.kind === 'link' && x.link === id) { x.kind = 'fixed'; delete x.link; }
        ui.dialog = null; changed(); return;
      }

      // ---- spending
      case 'new-entry': {
        const name = el.dataset.name || (d && d.type === 'envelope' ? d.name : S.spending.tracked[0]);
        if (!name) return;
        const key = ui.periodKey || nowKey(), rec = S.period(key);
        // dated today in this pay period or the next (spent now, from money paid early); undated in one gone by
        const e = { id: S.uid(), envelope: name, note: '', amount: 0, date: key >= nowKey() ? iso(today()) : null };
        rec.entries.push(e);
        return openDialog({ type: 'entry', id: e.id, isNew: true, back: d && d.type === 'envelope' ? d : null }, el);
      }
      case 'entry-env': { const rec = S.period(ui.periodKey || nowKey()); const e = rec.entries.find((x) => x.id === id); if (e) e.envelope = el.dataset.name; changed(); return; }
      case 'entry-delete': { const rec = S.period(ui.periodKey || nowKey()); rec.entries = rec.entries.filter((x) => x.id !== id); ui.dialog = d && d.back ? d.back : null; changed(); return; }
      case 'budget-plan': { const rec = S.period(ui.periodKey || nowKey()); delete rec.budgets[el.dataset.name]; changed(); return; }
      case 'track': S.spending.tracked = S.spending.tracked.concat([el.dataset.name]); ui.dialog = null; changed(); return;
      case 'untrack': S.spending.tracked = S.spending.tracked.filter((x) => !M.sameName(x, el.dataset.name)); ui.dialog = null; changed(); return;
      case 'free-next': if (el.dataset.val === 'next') S.spending.withNext = nextKey(); else delete S.spending.withNext; changed(); return;
      case 'paid': { const rec = S.period(ui.periodKey || nowKey()), n = el.dataset.name; if (rec.paid[n]) delete rec.paid[n]; else rec.paid[n] = true; changed(); return; }

      // ---- balance
      case 'add': {
        const what = el.dataset.what, b = S.balance, nid = S.uid();
        if (what === 'account') b.accounts.push({ id: nid, name: '', kind: 'spending', amount: 0 });
        if (what === 'pot') b.pots.push({ id: nid, name: '', saved: 0, line: '', extras: [] });
        if (what === 'fund') b.funds.push({ id: nid, name: '', kind: 'pension', amount: 0 });
        if (what === 'salary') b.salaries.push({ id: nid, company: '', date: iso(today()), amount: 0 });
        return openDialog({ type: what, id: nid, isNew: true }, el);
      }
      case 'acct-kind': S.balance.accounts.find((x) => x.id === id).kind = el.dataset.val; changed(); return;
      // an amount taken away from an account, a pot or a fund, or added to it; one that had less stops at 0
      case 'rec-by': {
        const [r, key] = record(el.dataset.what, id), by = d.by, sign = +el.dataset.d;
        if (!r || !(by > 0)) return;
        const was = r[key] || 0, now = sign > 0 ? was + by : was < 0 ? was - by : Math.max(0, was - by);
        r[key] = now;
        const said = { v: money(by), was: money(was), now: money(now) };
        d.byDone = { was, text: sign > 0 ? T('{v} added: it was {was}, now {now}.', said)
          : was >= 0 && was < by ? T('It had only {was}, so it stops at 0.', said) : T('{v} taken away: it was {was}, now {now}.', said) };
        d.by = null;
        changed(); return;
      }
      case 'rec-by-undo': {
        const [r, key] = record(el.dataset.what, id);
        if (!r || !d.byDone) return;
        r[key] = d.byDone.was; d.byDone = null; changed(); return;
      }
      case 'acct-delete': S.balance.accounts = S.balance.accounts.filter((x) => x.id !== id); for (const pt of S.balance.pots) pt.extras = pt.extras.filter((x) => !(x.kind === 'account' && x.ref === id)); ui.dialog = null; changed(); return;
      case 'pot-line': S.balance.pots.find((x) => x.id === id).line = el.dataset.name; changed(); return;
      case 'pot-delete': S.balance.pots = S.balance.pots.filter((x) => x.id !== id); ui.dialog = null; changed(); return;
      case 'extra-add': {
        const pot = S.balance.pots.find((x) => x.id === id), kind = el.dataset.kind;
        const x = { kind };
        if (el.dataset.ref) x.ref = el.dataset.ref;
        if (kind === 'amount') { x.name = ''; x.amount = 0; }
        pot.extras.push(x);
        ui.dialog = kind === 'amount' ? { type: 'extra-amount', id, i: pot.extras.length - 1, back: { type: 'pot', id } } : { type: 'pot', id };
        changed(); return;
      }
      case 'extra-delete': { const pot = S.balance.pots.find((x) => x.id === id); pot.extras.splice(+el.dataset.i, 1); changed(); return; }
      case 'fund-kind': S.balance.funds.find((x) => x.id === id).kind = el.dataset.val; changed(); return;
      case 'fund-delete': S.balance.funds = S.balance.funds.filter((x) => x.id !== id); ui.dialog = null; changed(); return;
      case 'sal-est': {
        const r = S.balance.salaries.find((x) => x.id === id), on = el.dataset.val === 'yes';
        if (on) { r.est = true; r.growth = r.growth || 0.1; } else { const h = M.salaryHistory(S.balance.salaries).find((x) => x.id === id); r.amount = Math.round(h ? h.amount : r.amount); delete r.est; delete r.growth; }
        changed(); return;
      }
      case 'sal-delete': S.balance.salaries = S.balance.salaries.filter((x) => x.id !== id); ui.dialog = null; changed(); return;

      // ---- settings
      case 'shift': settings().shift = el.dataset.val; changed(); return;
      case 'payday-day': settings().payday = +el.dataset.val; changed(); return;
      case 'export': exportFile(); return;
      case 'import': pickFile(); return;
      case 'restore-go': {
        S.restore(d.text);
        ui.dialog = null; ui.month = null; ui.periodKey = null; ui.hideRestore = true;
        render();
        openDialog({ type: 'message', title: T('Restored'), text: T('Everything from the backup is on this phone now.') });
        return;
      }
      case 'backup-connect': if (A()) A().backupConnect(); render(); return;
      case 'backup-disconnect': if (A()) A().backupDisconnect(); render(); return;
      case 'backup-freq': { const st = backupState(); if (A() && st) A().backupSet(el.dataset.val, st.wifiOnly); S.saveNow(); render(); return; }
      case 'backup-net': { const st = backupState(); if (A() && st) A().backupSet(st.frequency, el.dataset.val === 'wifi'); render(); return; }
      case 'lock': A().lockSet(el.dataset.val === 'yes'); render(); return;
      case 'backup-now': S.saveNow(); if (A()) A().backupNow(); render(); return;
      // Back up now, from a page's head (backupBtn): Drive in the Android app, its settings until it is connected, a
      // backup file in a browser
      case 'quick-backup': {
        const st = backupState(), as = (data) => act({ dataset: data, contains: (n) => el.contains(n) }, e);
        if (!st) return as({ act: 'export' });
        if (!st.connected) { ui.scroll.settings = 0; return as({ act: 'tab', tab: 'settings' }); }
        if (st.busy || ui.quick) return;
        S.saveNow(); A().backupNow();
        const q = ui.quick = { since: Date.now() };
        q.timer = setTimeout(() => { followQuick(); render(); }, 6500);
        render();
        return;
      }
      case 'quick-settings': closeDialog(); ui.scroll.settings = 0; return act({ dataset: { act: 'tab', tab: 'settings' }, contains: (n) => el.contains(n) }, e);
      case 'backup-restore': if (A()) A().backupRestore(); render(); return;
      case 'restore-drive': closeDialog(); if (A()) A().backupRestore(); render(); return;
      case 'restore-file': closeDialog(); pickFile(); return;
    }
  }

  /** What a typed field sets. */
  function bind(el) {
    const k = el.dataset.bind, id = el.dataset.id, d = ui.dialog;
    let raw = el.value, v = null, f = null;
    if (el.hasAttribute('data-money')) {
      if (M.isFormula(raw)) { f = raw.trim(); v = M.calc(f); if (!isFinite(v)) v = null; }
      else {
        const caret = el.selectionStart, before = raw.slice(0, caret).replace(/[^0-9.]/g, '').length;
        const g = (raw.trim().startsWith('-') ? '-' : '') + group(raw);
        if (g !== raw) {
          el.value = g;
          let pos = 0, seen = 0;
          while (pos < g.length && seen < before) { if (/[0-9.]/.test(g[pos])) seen++; pos++; }
          el.setSelectionRange(pos, pos);
        }
        v = parse(g);
      }
    }
    const b = S.balance;
    switch (k) {
      case 'line-name': { const l = findLine(id), old = l.name; l.name = raw; if (old.trim()) S.renamed(old, raw.trim()); break; }
      case 'line-note': findLine(id).note = raw; break;
      case 'line-by': case 'rec-by': d.by = v; render(); return;
      // a sum keeps only its total; one still being typed waits until it adds up
      case 'line-v': {
        if (f && v == null) return;
        const l = findLine(id);
        (l.v = l.v || new Array(12).fill(0))[+el.dataset.m] = v || 0;
        if (d.byDone) { d.byDone = null; render(); }
        break;
      }
      case 'line-price': { if (f && v == null) return; findLine(id).price = v || 0; break; }
      case 'budget': { const rec = S.period(ui.periodKey || nowKey()); if (v == null) delete rec.budgets[el.dataset.name]; else rec.budgets[el.dataset.name] = v; break; }
      case 'entry-amount': { const e = S.period(ui.periodKey || nowKey()).entries.find((x) => x.id === id); e.amount = v || 0; break; }
      case 'entry-note': { const e = S.period(ui.periodKey || nowKey()).entries.find((x) => x.id === id); e.note = raw; break; }
      case 'entry-date': { const e = S.period(ui.periodKey || nowKey()).entries.find((x) => x.id === id); e.date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null; break; }
      case 'acct-name': b.accounts.find((x) => x.id === id).name = raw; break;
      case 'acct-amount': { if (f && v == null) return; b.accounts.find((y) => y.id === id).amount = v || 0; if (d) d.byDone = null; break; }
      case 'pot-name': b.pots.find((x) => x.id === id).name = raw; break;
      case 'pot-saved': { if (f && v == null) return; b.pots.find((y) => y.id === id).saved = v || 0; if (d) d.byDone = null; break; }
      case 'extra-name': b.pots.find((x) => x.id === id).extras[+el.dataset.i].name = raw; break;
      case 'extra-amount': b.pots.find((x) => x.id === id).extras[+el.dataset.i].amount = v || 0; break;
      case 'fund-name': b.funds.find((x) => x.id === id).name = raw; break;
      case 'fund-amount': b.funds.find((x) => x.id === id).amount = v || 0; if (d) d.byDone = null; break;
      case 'sal-company': b.salaries.find((x) => x.id === id).company = raw; break;
      case 'sal-date': b.salaries.find((x) => x.id === id).date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null; break;
      case 'sal-amount': b.salaries.find((x) => x.id === id).amount = v || 0; break;
      case 'sal-growth': { const n = parse(raw); b.salaries.find((x) => x.id === id).growth = n == null ? 0 : n / 100; break; }
      case 'capacity': { const n = parse(raw); if (n != null && n > 0 && n < 100) settings().capacity = n / 100; break; }
      default: return;
    }
    changed();
  }

  // ---------------------------------------------------------------- events
  /** A light tick under the finger: the phone's own touch feedback in the app, the shortest buzz in a browser. */
  function feel(kind) {
    try {
      if (A() && A().feel) A().feel(kind);
      else if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(kind === 'tap' ? 8 : 5);
    } catch (err) { /* nothing to vibrate with */ }
  }
  function feelTap(el, e) {
    const sw = el.closest('.seg');
    if ((sw || el.classList.contains('chip') || el.classList.contains('ycol')) && el.getAttribute('aria-pressed') === 'true') return;
    if (el.dataset.act === 'step' && holdFired && e.detail !== 0) return;
    feel(sw || el.getAttribute('role') === 'switch' ? 'switch' : 'tap');
  }

  let holdTimer = 0, holdFired = false, swallowClick = false;
  document.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.closest('.layer') === null && ui.dialog && el.dataset.act !== 'close') return;
    feelTap(el, e);
    const round = e.target.closest('.btn.round');
    if (round && !round.disabled) MO.ring(round);
    act(el, e);
  });

  // a switch can be swiped across: the choice moves one place towards the swipe
  let swipe = null;
  document.addEventListener('pointerdown', (e) => {
    const sw = e.target.closest && e.target.closest('.seg');
    swipe = sw && e.isPrimary ? { sw, x: e.clientX, y: e.clientY } : null;
  });
  document.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const { sw, x, y } = swipe;
    swipe = null;
    const dx = e.clientX - x;
    if (Math.abs(dx) < 24 || Math.abs(dx) < Math.abs(e.clientY - y)) return;
    const btns = $$('button', sw), at = btns.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    const next = btns[Math.max(0, Math.min(btns.length - 1, at + (dx > 0 ? 1 : -1)))];
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 350);
    if (!next || next === btns[at] || next.disabled || (ui.dialog && !sw.closest('.layer'))) return;
    feel('switch');
    act(next, e);
  });
  document.addEventListener('pointercancel', () => { swipe = null; });

  // steppers repeat while held
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-act="step"]');
    if (!el || el.disabled || e.button !== 0) return;
    holdFired = false;
    clearTimeout(holdTimer);
    const again = (delay) => { holdTimer = setTimeout(() => { holdFired = true; const live = document.querySelector(`[data-act="step"][data-key="${el.dataset.key}"][data-d="${el.dataset.d}"]`); if (live && !live.disabled && stepKey(live.dataset.key, +live.dataset.d, +live.dataset.min, +live.dataset.max) !== false) { feel('step'); again(70); } }, delay); };
    again(420);
  });
  const stopHold = () => clearTimeout(holdTimer);
  document.addEventListener('pointerup', stopHold);
  document.addEventListener('pointercancel', stopHold);

  document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.bind) { bind(e.target); if (e.target.closest('.mcell')) fitMonths(); } });
  // leaving a field that holds a typed sum shows the total it kept
  document.addEventListener('change', (e) => { if (e.target.hasAttribute && e.target.hasAttribute('data-money') && M.isFormula(e.target.value)) render(); });
  // the salary chart picks the salary nearest the finger, and follows it along; the arrow keys step one salary
  let reading = null;
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest && e.target.closest('.sal-pick'); if (el) { reading = el; salaryAt(el, e.clientX); } });
  document.addEventListener('pointermove', (e) => { if (reading) salaryAt(reading, e.clientX); });
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { reading = null; });
  document.addEventListener('keydown', (e) => {
    const el = e.target.closest && e.target.closest('.sal-pick');
    if (!el || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    pickSalary(el, +el.getAttribute('aria-valuenow') + (e.key === 'ArrowRight' ? 1 : -1));
  });
  document.addEventListener('keydown', (e) => {
    if (!ui.dialog) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
    if (e.key === 'Enter' && e.target.matches('#layer input')) {
      e.preventDefault();
      const inputs = $$('#layer input');
      const i = inputs.indexOf(e.target);
      if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus(); else closeDialog();
    }
  });

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) askRestore(await file.text(), 'file', file.name);
  });
  /** The app's scroll bar ends where the tab bar begins, not under it. */
  function barFoot() { try { if (A() && A().tabs) A().tabs(Math.round($('#tabbar').getBoundingClientRect().height)); } catch (e) { /* an older app */ } }
  window.addEventListener('resize', () => { fitSwitches(); fitMonths(); barFoot(); });
  window.addEventListener('pagehide', () => S.saveNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) S.saveNow(); else render(); });

  /**
   * The melt at the top of the screen: a strip a little taller than the status bar, where every line of the page is drawn from
   * further down the nearer it is to the edge, so what passes there stretches up, hardly at first. A map tells the filter how far, by its
   * green; the blurs over it are css/app.css's. Where the filter isn't known, the strip only dims.
   */
  function melt() {
    const strip = $('.page-shade'), w = strip.offsetWidth, h = strip.offsetHeight, far = h * 0.5;
    if (!w || !h || !window.CSS || !CSS.supports('backdrop-filter', 'url(#melt)')) return;
    const map = Object.assign(document.createElement('canvas'), { width: 1, height: h * 2 }), g = map.getContext('2d');
    for (let y = 0; y < h * 2; y++) {
      g.fillStyle = `rgb(128 ${Math.round((Math.pow(1 - (y + 0.5) / (h * 2), 2) / 2 + 0.5) * 255)} 128)`;
      g.fillRect(0, y, 1, 1);
    }
    const box = `x="0" y="0" width="${w}" height="${h}"`, old = $('svg', strip);
    if (old) old.remove();
    strip.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="melt" filterUnits="userSpaceOnUse" ${box} color-interpolation-filters="sRGB">
      <feImage href="${map.toDataURL()}" ${box} preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="0" data-far="${far * 2}" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`);
    document.documentElement.classList.add('melts');
    melted = -1; dimTop();
  }
  /** The top of the screen is the picture's until the page is scrolled; then what passes under the clock melts into the dark, more with each pixel up to 56. */
  let melted = -1;
  function dimTop() {
    const x = Math.max(0, Math.min(1, window.scrollY / 56)), much = x * x * (3 - 2 * x);
    if (much === melted) return;
    melted = much;
    document.documentElement.classList.toggle('scrolled', much > 0);
    $('.page-shade').style.setProperty('--melt', much.toFixed(3));
    const pull = $('#melt feDisplacementMap');
    if (pull) pull.setAttribute('scale', (pull.dataset.far * much).toFixed(1));
  }
  window.addEventListener('scroll', dimTop, { passive: true });
  /** How tall the phone's status bar is, in the page's pixels, from the Android app: the page is drawn under it. */
  const insetTop = (px) => { if (px > 0) document.documentElement.style.setProperty('--inset-top', Math.max(8, px) + 'px'); };
  if (window.ResizeObserver) new ResizeObserver(melt).observe($('.page-shade'));
  try { if (A() && A().insetTop) insetTop(A().insetTop()); } catch (e) { /* an older app */ }

  // ---------------------------------------------------------------- start
  document.documentElement.lang = I.lang;
  document.title = 'Bóveda';
  for (const [sel, label] of [['#page-planner', 'Planner'], ['#page-spending', 'Spending'], ['#page-balance', 'Balance'], ['#page-settings', 'Settings'], ['#tabbar', 'Pages']]) {
    const el = $(sel); if (el) el.setAttribute('aria-label', T(label));
  }
  render();
  barFoot();
  centreChips(false);
  window.Lock.whenOpen(() => { MO.pageIn($('#page-' + ui.tab)); arrive(ui.tab); }, parts); // behind the vault's door it waits (js/lock.js)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !A()) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is a bonus */ });
  }
  /** The Android back button: closes the dialog, then returns to the planner; false when there is nothing to undo. */
  function back() {
    if (ui.dialog) { closeDialog(); return true; }
    if (ui.tab !== 'planner') { act({ dataset: { act: 'tab', tab: 'planner' }, getAttribute: () => null, contains: () => false }); return true; }
    return false;
  }
  window.MonthApp = {
    render, ui, back, insetTop,
    /** The Android app's backup changed state (connected, backed up, failed). */
    backupChanged() { followQuick(); render(); },
    /** A backup fetched from Google Drive, to ask about before it replaces what is here. */
    restoreFrom(text) { askRestore(text, 'drive'); },
  };
})();
