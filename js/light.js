/*
 * The app's light, alive. Behind the top of every page it is silk: long folds falling side by side, a banknote's green, then a
 * line of soft yellow, then gold in their heart (neighbours on the wheel, so nothing clashes), swaying where they are, each at its
 * own pace, so it never repeats. The planner's bars have the same grain and softer colours, lit
 * from the foot, and hold still; under the salary's line the grain scatters away. On the open section's total two soft swirls in its money's colour sway where they are,
 * quieter behind the words. Over both lies the grain of Paper's Grain Gradient (vendor/paper): it gives
 * the light a little more or less, as spray does, with a few specks of the next colour, and holds still while the light moves under it.
 * So it is drawn once for each size, and only the light 30 times a second.
 * Each comes in over its still picture (assets/ground.webp and veil-*.webp, made of these same shaders by
 * tools/light.js). All is drawn with WebGL, and only while it can be seen: not in the background, not scrolled away,
 * not under a dialog. Where the phone can't, or its animations are off, the still pictures (css/app.css) are there instead.
 */
(function (root) {
  'use strict';
  const EVERY = 1000 / 30; // ms between two pictures
  // what each light is, from none to the most: the page's silk, near black, a banknote's green, a line of soft yellow, gold in the heart of a
  // fold and dark again; then each kind of money's, by --light (css/app.css), through its colour in the charts and back
  const HEAT = [[0, '#040A06'], [.20, '#10261A'], [.31, '#3B7355'], [.395, '#9CCBA8'], [.47, '#F6E6B4'], [.55, '#E6C068'], [.635, '#A87C28'], [.74, '#523B10'], [.85, '#120D04']];
  const COLOURS = [HEAT, ...[
    ['#181C20', '#252C32', '#515C67', '#BAC3CB', '#7B8792', '#323B42', '#181C20'], // silver
    ['#131E18', '#22382C', '#49765E', '#9EDAB9', '#69AB88', '#335543', '#131E18'], // emerald
    ['#1D0B0F', '#33151C', '#7C3746', '#D196A0', '#A65063', '#5A2732', '#1D0B0F'], // burgundy
    ['#1B1820', '#2E2935', '#665B72', '#A296AD', '#847790', '#483F51', '#1B1820'], // heather
    ['#1F180F', '#322A1E', '#6F5D44', '#B5A18A', '#8D7A61', '#4E4130', '#1F180F'], // sand
  ].map((row) => [HEAT[0], ...row.map((c, i) => [[.18, .34, .50, .62, .75, .90, 1][i], c])]), ...[
    // the planner's bars, softer than the page's silk: near black, the money's own colour, and past it soft yellow, which only their specks reach
    ['#0D1012', '#181C20', '#323B42', '#646F7A', '#7B8792', '#ddd2ad', '#FFE08E', '#FFE9B4'], // expenses
    ['#0A120E', '#131E18', '#335543', '#588E72', '#69AB88', '#cfdda4', '#FFE08E', '#FFE9B4'], // savings
    ['#0F0608', '#1D0B0F', '#5A2732', '#8E4253', '#A65063', '#e8bb97', '#FFE08E', '#FFE9B4'], // debt
  ].map((row) => row.map((c, i) => [i / 14, c])),
    // the silk on the vault's wall (js/lock.js): the page's, in its greens alone, so the gold is the wheel's
    [[0, '#06110B'], [.20, '#0C2115'], [.33, '#1B4530'], [.45, '#35694D'], [.56, '#5F9A79'], [.66, '#35694D'], [.80, '#143524'], [1, '#0A1D12']]], BARS = 6, WALL = 9; // the first of the bars' rows; the wall's
  /** A row of COLOURS as one continuous blend, 256 steps, smoothed so that no colour leaves a ring. */
  function blend(row) {
    const stops = COLOURS[row].map(([at, c]) => [at, ...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]), soft = row === WALL ? .0309 : row >= BARS ? .02 : row ? .0356 : .0309;
    const at = (x, k) => {
      const n = stops.findIndex((s) => s[0] >= x);
      if (n < 1) return n ? stops[stops.length - 1][k] : stops[0][k];
      const [a, b] = [stops[n - 1], stops[n]];
      return a[k] + (b[k] - a[k]) * (x - a[0]) / (b[0] - a[0]);
    };
    const out = new Uint8Array(256 * 4).fill(255);
    for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) {
      let sum = 0, all = 0;
      for (let d = -3; d <= 3; d += .1) { const w = Math.exp(-d * d / 2); all += w; sum += w * at(i / 255 + d * soft, k + 1); }
      out[i * 4 + k] = Math.round(sum / all);
    }
    return out;
  }
  const HEAD = `#version 300 es
    precision highp float; precision highp int;
    uniform vec2 box;
  `;
  const VERTEX = `#version 300 es
    in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

  // The grain, and that it moves the light along its colours (film, below), are from Paper Shaders 0.0.84's grain-gradient, Copyright 2026 Paper,
  // Apache License 2.0 (vendor/paper/LICENSE). Changed here: the grain is worked out once, into a picture; the shapes are our own.
  const GRAIN = HEAD + `
    uniform sampler2D noise; uniform float wide; out vec4 o; // wide: the picture's width in its own units
    vec2 rotate(vec2 uv, float th) { return mat2(cos(th), sin(th), -sin(th), cos(th)) * uv; }
    vec3 permute(vec3 x) { return mod(((x * 34.) + 1.) * x, 289.); }
    float snoise(vec2 v) {
      const vec4 C = vec4(.211324865405187, .366025403784439, -.577350269189626, .024390243902439);
      vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = (x0.x > x0.y) ? vec2(1., 0.) : vec2(0., 1.);
      vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod(i, 289.);
      vec3 p = permute(permute(i.y + vec3(0., i1.y, 1.)) + i.x + vec3(0., i1.x, 1.));
      vec3 m = max(.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.); m = m * m; m = m * m;
      vec3 x = 2. * fract(p * C.www) - 1., h = abs(x) - .5, a0 = x - floor(x + .5);
      m *= 1.79284291400159 - .85373472095314 * (a0 * a0 + h * h);
      return 130. * dot(m, vec3(a0.x * x0.x + h.x * x0.y, a0.yz * x12.xz + h.yz * x12.yw));
    }
    float randomR(vec2 p) { return texture(noise, fract(floor(p) / 100. + .5)).r; }
    float valueNoiseR(vec2 st) {
      vec2 i = floor(st), f = fract(st), u = f * f * (3. - 2. * f);
      return mix(mix(randomR(i), randomR(i + vec2(1., 0.)), u.x), mix(randomR(i + vec2(0., 1.)), randomR(i + vec2(1.)), u.x), u.y);
    }
    float fbm(vec2 n) { float a = .2, all = 0.; for (int i = 0; i < 3; i++) { n = rotate(n, .3); all += valueNoiseR(n) * a; n *= 1.99; a *= .6; } return all; }
    void main() {
      vec2 g = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y) * wide / box.x * 1.25; // the specks' size: more is finer
      float base = snoise(g * .5);
      float edge = base * snoise(g * .2) - fbm(.002 * g + 10.) - fbm(.003 * g);
      float specks = .75 * base - fbm(.001 * g) - fbm(rotate(.4 * g, 2.));
      o = vec4(clamp(edge * .25 + .5, 0., 1.), clamp(specks, 0., 1.), 0., 1.);
    }`;
  const FILM = HEAD + `
    uniform float t; uniform sampler2D grain, ramp; out vec4 o;
    vec3 film(float v) { // the light's colour, where the grain gives it a little more or less light, or a speck of the next colour
      vec2 g = texelFetch(grain, ivec2(gl_FragCoord.xy), 0).rg;
      v += .06 * ((g.x - .5) * 4. + .32) + .2 * (g.y - .026); // about its mean, so the light stays as it is
      return texture(ramp, vec2(v * (255. / 256.) + .5 / 256., .5)).rgb;
    }
`;
  // two soft swirls over the whole card, swaying where they are; its units are 346 across and 101 down
  const VEIL = FILM + `
    float swirl(vec2 q, vec4 a, vec4 s) { // from a.xy to a.zw, rising as an S; s: its peak, its soft edge, its longer melt, how far it curls
      float u = (q.x - a.x) / (a.z - a.x), k = clamp(u, 0., 1.), lean = ((a.w - a.y) * 6. * k * (1. - k) + 6.2832 * s.w * cos(6.2832 * k)) / (a.z - a.x);
      float d = (q.y - mix(a.y, a.w, k * k * (3. - 2. * k)) - s.w * sin(6.2832 * k)) / sqrt(1. + lean * lean);
      float on = smoothstep(-.05, .35, u) * (1. - smoothstep(.7, 1.08, u)), w = 1. + .8 * (1. - on);
      return s.x * on * exp(-pow(abs(d) / ((d > 0. ? s.y : s.z) * w), d > 0. ? 1.7 : 1.4));
    }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y), q = at * 346. / box.x; q.y *= 101. / (box.y * 346. / box.x);
      vec2 a = q + vec2(12. * sin(t * .31 + q.y * .02), 7. * sin(t * .43 + q.x * .013) + 3. * sin(t * .29 - q.x * .021));
      vec2 b = q + vec2(12. * sin(t * .27 + 2. - q.y * .02), 7. * sin(t * .37 + 1.7 + q.x * .012) + 3. * sin(t * .33 + q.x * .023));
      float v = 0.;
      v = max(swirl(a, vec4(20., -10., 450., 66.), vec4(.61, 24., 42., -20.)), swirl(b, vec4(-110., 34., 330., 112.), vec4(.58, 23., 42., 18.)));
      v *= mix(.68, 1., smoothstep(215., 320., q.x)) * (1. - .45 * smoothstep(52., 70., at.y * 346. / box.x)); // quieter behind the words and the bar
      o = vec4(film(v), 1.);
    }`;

  // the silk behind the page's top, in units of 390 across: long folds falling side by side, each with its own sway (at the
  // pace of the totals' swirls: once in 15 to 26 seconds), width
  // and light, lit as the totals' swirls are: softly ended under it, melting longer over it
  const SILK = FILM + `
    float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float silk(vec2 q) {
      vec2 r = vec2(q.x * .921 + q.y * .389, q.y * .921 - q.x * .389); // x along the folds, y across them
      float v = 0., first = floor(r.y / 118.);
      for (int n = -1; n < 4; n++) { // the ones near enough to be seen here
        float i = first + float(n), h = hash(vec3(i + 20., 3., 7.)), g = hash(vec3(i + 20., 9., 2.));
        float a = r.x * (.0085 + .003 * h) + 6.28 * g + t * (.29 + .14 * h), b = r.x * .0047 + 2.6 * i - t * .24;
        float lean = 20. * (.0085 * cos(a) + .0037 * cos(b));
        float d = (r.y - (i + .35 * (h - .5)) * 118. - 20. * (sin(a) + .8 * sin(b))) / sqrt(1. + lean * lean);
        float on = .42 + .58 * (.5 + .5 * sin(r.x * .0105 + 4. * g + 1.9 * i + t * .31));
        v = max(v, (.5 + .16 * g) * on * exp(-pow(abs(d) / (d > 0. ? 30. * (.8 + .5 * h) : 62. * (.8 + .5 * g)), d > 0. ? 1.7 : 1.4)));
      }
      return .10 + .92 * v;
    }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y), q = at * 390. / box.x;
      o = vec4(film(silk(q)) * (.66 + .34 * smoothstep(14., 50., q.y)), 1.); // quieter behind the clock
    }`;

  // the planner's bars: each kind of money brightest at its foot and dark toward its head, the same at the same height in every month
  const LIT = FILM.replace('vec3 film(float v)', 'vec3 film(float v, float row)').replace('256., .5))', '256., row))') + `
    uniform float tall, sides[24], tops[36], feet[36], spans[6], grown[12]; // each month's sides and each part's top and foot, in pixels; how far a month has grown, 0 to 1; where each kind starts and ends in the year, in units of 318 across
    void main() {
      vec2 at = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y), q = at * vec2(318. / box.x, tall / box.y);
      int month = clamp(int(at.x * 12. / box.x), 0, 11), kind = 0;
      o = vec4(0.);
      if (at.x < sides[month * 2] || at.x > sides[month * 2 + 1]) return;
      while (kind < 3 && (at.y < tops[month * 3 + kind] || at.y > feet[month * 3 + kind])) kind++;
      if (kind > 2) return; // no bar here
      float row = (float(kind) + .5) / 3., foot = spans[kind * 2], up = clamp(((tall - q.y) / max(grown[month], .001) - foot) / (spans[kind * 2 + 1] - foot), 0., 1.);
      o = vec4(film(.05 + .265 * pow(1. - up, 1.25), row), 1.);
      if (at.y < tops[month * 3 + kind] + floor(1.5 * box.x / 318. + .5)) o.rgb = texture(ramp, vec2(4. / 14., row)).rgb; // the line it ends in
      if (tops[month * 3 + kind] >= 0. && at.y < box.y * .2) o.rgb *= .7; // past the income
    }`;

  const calm = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const load = (src) => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = src; });
  let layer = null; // the dialogs' layer, hidden while none is open

  /** What draws in one WebGL context: programs by their text, their figures by name, and pictures. */
  function tools(gl) {
    const part = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over it all
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); // figures, not colours
    function program(text) {
      const prog = gl.createProgram(), at = {};
      gl.attachShader(prog, part(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(prog, part(gl.FRAGMENT_SHADER, text));
      gl.bindAttribLocation(prog, 0, 'p');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('no program');
      /** Draws with these figures: a number, a pair, or a picture. */
      return (values) => {
        gl.useProgram(prog);
        for (const [name, v] of Object.entries(values)) {
          if (!(name in at)) at[name] = gl.getUniformLocation(prog, name);
          if (v instanceof WebGLTexture) { const u = name === 'grain' ? 1 : 0; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at[name], u); }
          else if (typeof v === 'number') gl.uniform1f(at[name], v);
          else if (v.length > 2) gl.uniform1fv(at[name], v);
          else gl.uniform2fv(at[name], v);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
    }
    /** A picture, blends of 256 steps (one a row), or an empty one of this size to draw into. */
    function image(img, w, h) {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      if (img instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, img.length / 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
      else if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, img ? gl.LINEAR : gl.NEAREST);
      return t;
    }
    /** The grain for a picture so many units wide: drawn when its size is new, kept while it isn't. */
    function grain(noise, wide) {
      const show = program(GRAIN), from = image(noise), onto = gl.createFramebuffer();
      let made = null, size = '';
      return (box) => {
        if (size === box.join()) return made;
        size = box.join();
        if (made) gl.deleteTexture(made);
        made = image(null, box[0], box[1]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, onto);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
        show({ noise: from, wide, box });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return made;
      };
    }
    return { program, image, grain };
  }

  /** The total's light, in its money's colours. */
  function veil(gl, [noise]) {
    const { program, image, grain } = tools(gl), show = program(VEIL), film = grain(noise, 346), ramps = {};
    let row = 1;
    return {
      /** Takes the colours of the section it lies on (--light, css/app.css); whether they are new. */
      wear(home) { const was = row; row = +getComputedStyle(home).getPropertyValue('--light') || 1; return row !== was; },
      draw: (clock, box) => show({ grain: film(box), ramp: ramps[row] = ramps[row] || image(blend(row)), box, t: clock / 1000 }),
    };
  }

  /** The silk: it begins at some other moment each time. */
  function silk(gl, [noise], row = 0) {
    const { program, image, grain } = tools(gl), show = program(SILK), film = grain(noise, 390), ramp = image(blend(row)), from = Math.random() * 900;
    return { draw: (clock, box) => show({ grain: film(box), ramp, box, t: from + clock / 1000 }) };
  }

  const wall = (gl, pictures) => silk(gl, pictures, WALL);

  /** The bars' light, at their very size over the stretched still one: it grows with them (js/motion.js), drawn for where they are
   *  in each frame: the light rises with its bar, the grain holds still and is there from the first one, never stretched; then it rests until they change. */
  function bars(gl, [noise]) {
    const { program, image, grain } = tools(gl), show = program(LIT), film = grain(noise, 318);
    const ramp = image(new Uint8Array([0, 1, 2].flatMap((k) => Array.from(blend(BARS + k)))));
    const sides = new Float32Array(24), tops = new Float32Array(36), feet = new Float32Array(36), spans = new Float32Array(6), grown = new Float32Array(12).fill(1);
    let stacks = [], tall = 1, was = '', done = false, growing = false, fresh = true;
/** It comes in over the still one once, when the app opens; from then on it is all there is (.whole, css/app.css). */
    function appear() {
      fresh = false;
      const whole = () => { gl.canvas.className = 'whole'; }, a = gl.canvas.animate && gl.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease' });
      if (a) a.onfinish = whole; else whole();
    }
    /** Takes the bars' places from the page, in the picture's pixels (a wide page is zoomed); whether they are new. */
    function wear(home) {
      const all = getComputedStyle(home.parentNode), from = home.getBoundingClientRect(), x = (v) => Math.round((v - from.left) * gl.canvas.width / from.width), y = (v) => Math.round((v - from.top) * gl.canvas.height / from.height);
      tall = home.clientHeight * 318 / (home.clientWidth || 318);
      ['expense', 'saving', 'debt'].forEach((k, i) => ['foot', 'head'].forEach((end, j) => { spans[i * 2 + j] = (parseFloat(all.getPropertyValue(`--${k}-${end}`)) || 0) / 100 * tall; }));
      tops.fill(0); feet.fill(0);
      stacks = Array.from(home.parentNode.querySelectorAll('.ystack'));
      stacks.forEach((stack, month) => {
        const box = stack.getBoundingClientRect();
        grown[month] = box.height / from.height;
        sides[month * 2] = x(box.left); sides[month * 2 + 1] = x(box.right);
        for (const el of stack.querySelectorAll('i:not(.over)')) {
          const i = month * 3 + (el.classList.contains('y-expense') ? 0 : el.classList.contains('y-saving') ? 1 : 2), r = el.getBoundingClientRect();
          tops[i] = y(r.top); feet[i] = y(r.bottom);
        }
      });
      const now = [sides, tops, feet, spans, grown].join(), other = now !== was;
      was = now; done = false; // they may be about to grow: the next picture tells
      return other;
    }
    return {
      wear,
      rests: () => done,
      grows: () => growing,
      draw(clock, box, home) {
        if (home) {
          const was = growing;
          growing = stacks.some((s) => s.getAnimations && s.getAnimations().length);
          if (growing || was) wear(home); // where they are now, and once more where they end
          if (fresh) appear();
        }
        show({ grain: film(box), ramp, box, tall, sides, tops, feet, spans, grown });
        done = !growing;
      },
      /** One kind's, whole, for the still picture. */
      whole(kind, [w, h]) {
        tall = h * 318 / w;
        for (let m = 0; m < 12; m++) { sides[m * 2 + 1] = w; tops[m * 3 + kind] = -h; feet[m * 3 + kind] = h; }
        spans.set([0, tall, 0, tall, 0, tall]);
      },
    };
  }

  /** A living picture: `where` finds the element it lies in, on the page that shows; `make` draws it from its pictures. */
  function picture(where, make, names) {
    let gl = null, canvas = null, art = null, home = null, sizes = null, looking = null;
    let asked = false, off = false, seen = true, going = 0, last = 0, clock = 0;
    function start(pictures) {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2', { alpha: make === bars, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
      if (!gl) return give();
      art = make(gl, pictures); // throws where the phone can't: the still picture stays
      canvas.addEventListener('webglcontextlost', give); // the phone took the graphics back: the still picture again
      sizes = new ResizeObserver(size);
      looking = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; go(); });
      place();
      if (canvas.animate && make !== bars) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease' }); // over the still picture
    }
    function give() {
      off = true;
      cancelAnimationFrame(going); going = 0;
      if (canvas) canvas.remove();
      if (sizes) { sizes.disconnect(); looking.disconnect(); }
    }
    const draw = () => art.draw(clock, [canvas.width, canvas.height], home);
    function size() {
      if (off || !home || !home.clientWidth) return;
      const px = Math.min(root.devicePixelRatio || 1, make === wall ? 2 : 3); // the wall is the whole screen
      const size = make === bars ? home.getBoundingClientRect() : { width: home.clientWidth, height: home.clientHeight };
      const w = Math.round(size.width * px), h = Math.round(size.height * px);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      if (art.wear) art.wear(home);
      draw();
    }
    const moving = () => !off && art && !(art.rests && art.rests()) && home && home.isConnected && seen && !document.hidden && !calm.matches && (make === wall || !document.documentElement.classList.contains('locked')) && !(layer && !layer.hidden);
    function go() { if (!going && moving()) { last = 0; going = requestAnimationFrame(frame); } }
    function frame(now) {
      going = 0;
      if (!moving()) return;
      if (!last) last = now - EVERY;
      if (now - last >= EVERY - 4 || (art.grows && art.grows())) { clock += Math.min(66, now - last); last = now; draw(); }
      going = requestAnimationFrame(frame);
    }
    function place() {
      if (off || calm.matches) return;
      if (!asked) { asked = true; Promise.all(names.map(load)).then(start).catch(give); }
      if (!looking) return;
      const to = document.querySelector(where), other = to && art.wear && art.wear(to);
      if (to !== home) {
        sizes.disconnect(); looking.disconnect();
        home = to; seen = true;
        if (to) { to.appendChild(canvas); sizes.observe(to); looking.observe(to.parentNode); size(); }
        // the bars may be about to grow (js/app.js arrive): the next frame tells, and draws their light where they are
      } else if (other && !(art.rests && moving())) draw();
      go();
    }
    const rest = () => { if (canvas) canvas.remove(); home = null; };
    return { place, go, rest };
  }

  const pictures = [
    picture('.lock:not([hidden]):not(.opening) .v-silk', wall, ['vendor/paper/noise.png']),
    picture('.page:not([hidden]) > .stage > .scene > i', silk, ['vendor/paper/noise.png']),
    picture('.page:not([hidden]) .veil', veil, ['vendor/paper/noise.png']),
    picture('.page:not([hidden]) .ylight', bars, ['vendor/paper/noise.png']),
  ];

  /*
   * The light under the salary's line: sand specks, thick at each salary's top and scattering until only the card is left (never a
   * darker colour on their way), the brightest toward soft yellow. It gathers at the salary picked. No WebGL and nothing moving: its specks are
   * worked out once, at its very size, and again only when the salaries or the size change; to another salary picked, only the brightness glides.
   */
  const REACH = 130, GATHERS = 60, sprayed = new WeakMap(); // how far down it goes and how wide it gathers, in the chart's units; what each has painted
  function spray(el) {
    const { from, wide, tall, steps, shape, near } = el.dataset, r = el.getBoundingClientRect(), px = Math.min(root.devicePixelRatio || 1, 3);
    const w = Math.round(r.width * px), h = Math.round(r.height * px), place = [w, h, from, wide, steps, shape].join();
    let it = sprayed.get(el);
    if (!w || !h) return;
    if (!it || it.place !== place) {
      if (it) cancelAnimationFrame(it.going);
      const canvas = (it && it.canvas) || el.appendChild(document.createElement('canvas')), spare = document.createElement('canvas');
      canvas.width = spare.width = w; canvas.height = spare.height = h;
      const lay = (glow) => specks(w, h, { from: +from, tall: +tall, kx: w / wide, ky: h / tall, steps: steps.split(',').map((q) => q.split(' ').map(Number)), shape, glow, own: getComputedStyle(el).getPropertyValue('--sal').trim() });
      sprayed.set(el, it = { place, canvas, spare, quiet: lay(0), bright: lay(1), at: +near, going: 0 });
      gather(it, (it.at - from) * w / wide, GATHERS * w / wide);
    }
    it.to = +near;
    if (it.going || it.at === it.to) return;
    // the light glides after the salary picked, from wherever it is by then
    let last = performance.now();
    const step = (now) => {
      it.at += (it.to - it.at) * (1 - Math.exp(-Math.max(0, now - last) / 70));
      last = now;
      if (Math.abs(it.to - it.at) < .4 || calm.matches) it.at = it.to;
      gather(it, (it.at - from) * w / wide, GATHERS * w / wide);
      it.going = it.at === it.to || !el.isConnected ? 0 : requestAnimationFrame(step);
    };
    it.going = requestAnimationFrame(step);
  }
  /** Shows the bright light around `x` and the quiet one elsewhere, each as much as the other isn't: the specks stay where they are. */
  function gather({ canvas, spare, quiet, bright }, x, wide) {
    const { width: w, height: h } = canvas, near = canvas.getContext('2d').createLinearGradient(x - 2.6 * wide, 0, x + 2.6 * wide, 0);
    for (let i = 0; i <= 26; i++) near.addColorStop(i / 26, `rgb(0 0 0 / ${i % 26 ? Math.exp(-((i / 5 - 2.6) ** 2)).toFixed(4) : 0})`);
    const lay = (to, light, how) => {
      const pen = to.getContext('2d');
      pen.globalCompositeOperation = 'copy'; pen.drawImage(light, 0, 0);
      pen.globalCompositeOperation = how; pen.fillStyle = near; pen.fillRect(0, 0, w, h);
      return pen;
    };
    lay(spare, bright, 'destination-in');
    const pen = lay(canvas, quiet, 'destination-out');
    pen.globalCompositeOperation = 'lighter'; pen.drawImage(spare, 0, 0);
  }
  /** The light at its quietest (glow 0) or its brightest (1), all along. */
  function specks(w, h, { from, tall, kx, ky, steps, shape, glow, own }) {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = canvas.getContext('2d'), out = pen.createImageData(w, h);
    const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mine = hex(own), yellow = hex('#FFE08E');
    const step = Array.from({ length: w }, (_, x) => steps.find(([a, b]) => x / kx + from >= a && x / kx + from < b));
    for (let y = 0; y < h; y++) {
      let seed = (y + 1) * 7919, bright = 0; // so it is the same each time
      const chance = () => { seed = (seed + 0x6D2B79F5) | 0; let k = Math.imul(seed ^ seed >>> 15, 1 | seed); k = k + Math.imul(k ^ k >>> 7, 61 | k) ^ k; return ((k ^ k >>> 14) >>> 0) / 4294967296; };
      for (let x = 0; x < w; x++) {
        bright = chance() < .05 ? chance() : bright * .45;
        const speck = chance(), s = step[x];
        if (!s || y / ky < s[2] - 3) continue;
        const left = 1 - Math.min(1, Math.max(0, (y / ky - s[2]) / Math.min(REACH, tall - s[2]))), much = (.62 + .75 * glow) * Math.pow(left, 2.4 - .2 * glow), glint = (bright * .5 + glow * .3 * left) * left, i = (y * w + x) * 4;
        for (let k = 0; k < 3; k++) out.data[i + k] = mine[k] + (yellow[k] - mine[k]) * glint;
        out.data[i + 3] = 255 * (Math.min(.95, much * (.35 + .25 * glow)) + (speck < much * .8 ? (.6 - .25 * glow) * (.45 + .55 * left) : 0));
      }
    }
    pen.putImageData(out, 0, 0);
    pen.globalCompositeOperation = 'destination-in'; // within the line and its eased corners
    pen.setTransform(kx, 0, 0, ky, -from * kx, 0);
    pen.fill(new Path2D(shape));
    return canvas;
  }
  const spraying = root.ResizeObserver && new ResizeObserver((all) => all.forEach((x) => spray(x.target)));
  const sprays = () => document.querySelectorAll('.sal-light').forEach((el) => { if (spraying) spraying.observe(el); spray(el); });

  const go = () => pictures.forEach((x) => x.go());
  /** Puts the living pictures on the page that shows (they go with you from tab to tab), and starts or rests them; to
   *  call whenever the pages are drawn. */
  function place() {
    if (!layer && (layer = document.getElementById('layer'))) new MutationObserver(go).observe(layer, { attributes: true, attributeFilter: ['hidden'] });
    pictures.forEach((x) => x.place());
    sprays();
  }
  document.addEventListener('visibilitychange', go);
  if (calm.addEventListener) calm.addEventListener('change', () => { if (calm.matches) pictures.forEach((x) => x.rest()); else place(); });
  /** One still picture, as a data URL (tools/light.js): the page's for row 0, else the total's in that row's colours, or the bars'. */
  async function still(row, w, h) {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), gl = canvas.getContext('webgl2', { alpha: false });
    const art = (row === WALL ? wall : row >= BARS ? bars : row ? veil : silk)(gl, [await load('vendor/paper/noise.png')]);
    if (row && row < BARS) { const home = document.body.appendChild(document.createElement('i')); home.style.setProperty('--light', row); art.wear(home); home.remove(); }
    gl.viewport(0, 0, w, h);
    if (row >= BARS && row < WALL) art.whole(row - BARS, [w, h]);
    art.draw(0, [w, h]);
    return canvas.toDataURL('image/webp', .86);
  }
  root.Light = { place, still, spray };
})(window);
