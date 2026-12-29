/*
 * The app's light, alive. Behind the top of every page it is silk: long folds falling side by side, teal, then a
 * line of soft yellow, then copper in their heart (opposite colours never touch), swaying where they are, each at its
 * own pace, so it never repeats. On the open section's total two soft swirls in its money's colour sway where they are,
 * quieter behind the words. Their colours and grain are those of Paper's Grain Gradient (vendor/paper): the grain wears
 * the edge of each colour as spray does, with a few darker specks, and holds still while the light moves under it.
 * So it is drawn once for each size, and only the light 30 times a second.
 * Each comes in over its still picture (assets/ground.webp and veil-*.webp, made of these same shaders by
 * tools/light.js). All is drawn with WebGL, and only while it can be seen: not in the background, not scrolled away,
 * not under a dialog. Where the phone can't, or its animations are off, the still pictures (css/app.css) are there instead.
 */
(function (root) {
  'use strict';
  const EVERY = 1000 / 30; // ms between two pictures
  // near black, then a fold's colours from its edge to its heart: the page's, then each kind of money's (--light, css/app.css)
  const COLOURS = [
    ['#020707', '#024A48', '#09A88E', '#FFDA7E', '#E0763A', '#9A4218'],
    ['#040D0D', '#1D293B', '#45566D', '#AAB9CD', '#8E9DB2'], // navy
    ['#040D0D', '#303126', '#625A49', '#BCB8A0', '#AAA58C'], // olive
    ['#040D0D', '#372625', '#795652', '#CFAFAB', '#B9908C'], // chestnut
    ['#040D0D', '#2D2B26', '#57534B', '#A09B90', '#827D73'], // stone
    ['#040D0D', '#322A1E', '#6F5D44', '#B5A18A', '#8D7A61'], // sand
  ].map((row) => row.flatMap((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)));
  const HEAD = `#version 300 es
    precision highp float; precision highp int;
    uniform vec2 box;
  `;
  const VERTEX = `#version 300 es
    in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

  // The grain and how it meets the colours (film, below) are from Paper Shaders 0.0.84's grain-gradient, Copyright 2026 Paper,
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
      vec2 g = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y) * wide / box.x; // specks of about a phone's pixel
      float base = snoise(g * .5);
      float edge = base * snoise(g * .2) - fbm(.002 * g + 10.) - fbm(.003 * g);
      float specks = .75 * base - fbm(.001 * g) - fbm(rotate(.4 * g, 2.));
      o = vec4(clamp(edge * .25 + .5, 0., 1.), clamp(specks, 0., 1.), 0., 1.);
    }`;
  const FILM = HEAD + `
    uniform float t; uniform sampler2D grain; uniform vec3 colours[6]; out vec4 o;
    vec3 film(float shape, int count, float soft, float rough, float specks) { // the colour of this much light, its edges worn by the grain
      vec2 g = texelFetch(grain, ivec2(gl_FragCoord.xy), 0).rg;
      float n = float(count);
      shape += rough * 2. / n * ((g.x - .5) * 4. + .5) + specks * 10. / n * g.y;
      float aa = fwidth(shape);
      shape = clamp(shape - .5 / n, 0., 1.);
      float lit = smoothstep(0., soft + 2. * aa, clamp(shape * n, 0., 1.)), at = shape * (n - 1.);
      vec3 c = colours[1];
      for (int i = 1; i < count; i++) c = mix(c, colours[i + 1], smoothstep(.5 - .5 * soft - aa, .5 + .5 * soft + aa, clamp(at - float(i - 1), 0., 1.)));
      return mix(colours[0], c, lit);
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
      o = vec4(film(.76 * v, 4, .9, .12, .14), 1.);
    }`;

  // the silk behind the page's top, in units of 390 across: long folds falling side by side, each with its own sway, width
  // and light, lit as the totals' swirls are: softly ended under it, melting longer over it
  const SILK = FILM + `
    float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float silk(vec2 q) {
      vec2 r = vec2(q.x * .921 + q.y * .389, q.y * .921 - q.x * .389); // x along the folds, y across them
      float v = 0., first = floor(r.y / 118.);
      for (int n = -1; n < 4; n++) { // the ones near enough to be seen here
        float i = first + float(n), h = hash(vec3(i + 20., 3., 7.)), g = hash(vec3(i + 20., 9., 2.));
        float a = r.x * (.0085 + .003 * h) + 6.28 * g + t * (.16 + .08 * h), b = r.x * .0047 + 2.6 * i - t * .13;
        float lean = 20. * (.0085 * cos(a) + .0037 * cos(b));
        float d = (r.y - (i + .35 * (h - .5)) * 118. - 20. * (sin(a) + .8 * sin(b))) / sqrt(1. + lean * lean);
        float on = .42 + .58 * (.5 + .5 * sin(r.x * .0105 + 4. * g + 1.9 * i + t * .17));
        v = max(v, (.5 + .16 * g) * on * exp(-pow(abs(d) / (d > 0. ? 30. * (.8 + .5 * h) : 62. * (.8 + .5 * g)), d > 0. ? 1.7 : 1.4)));
      }
      return v;
    }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, box.y - gl_FragCoord.y), q = at * 390. / box.x;
      float v = silk(q);
      o = vec4(film((.62 + .62 * v) * v, 5, 1., .1, .13) * (.66 + .34 * smoothstep(14., 50., q.y)), 1.); // quieter behind the clock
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
      /** Draws with these figures: a number, a pair, colours, or a picture. */
      return (values) => {
        gl.useProgram(prog);
        for (const [name, v] of Object.entries(values)) {
          if (!(name in at)) at[name] = gl.getUniformLocation(prog, name);
          if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at[name], 0); }
          else if (typeof v === 'number') gl.uniform1f(at[name], v);
          else if (v.length === 2) gl.uniform2fv(at[name], v);
          else gl.uniform3fv(at[name], v);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
    }
    /** A picture's figures, or an empty one of this size to draw into. */
    function image(img, w, h) {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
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
    return { program, grain };
  }

  /** The total's light, in its money's colours. */
  function veil(gl, [noise]) {
    const { program, grain } = tools(gl), show = program(VEIL), film = grain(noise, 346);
    let row = 1;
    return {
      /** Takes the colours of the section it lies on (--light, css/app.css); whether they are new. */
      wear(home) { const was = row; row = +getComputedStyle(home).getPropertyValue('--light') || 1; return row !== was; },
      draw: (clock, box) => show({ grain: film(box), colours: COLOURS[row], box, t: clock / 1000 }),
    };
  }

  /** The silk: it begins at some other moment each time. */
  function silk(gl, [noise]) {
    const { program, grain } = tools(gl), show = program(SILK), film = grain(noise, 390), from = Math.random() * 900;
    return { draw: (clock, box) => show({ grain: film(box), colours: COLOURS[0], box, t: from + clock / 1000 }) };
  }

  /** A living picture: `where` finds the element it lies in, on the page that shows; `make` draws it from its pictures. */
  function picture(where, make, names) {
    let gl = null, canvas = null, art = null, home = null, sizes = null, looking = null;
    let asked = false, off = false, seen = true, going = 0, last = 0, clock = 0;
    function start(pictures) {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
      if (!gl) return give();
      art = make(gl, pictures); // throws where the phone can't: the still picture stays
      canvas.addEventListener('webglcontextlost', give); // the phone took the graphics back: the still picture again
      sizes = new ResizeObserver(size);
      looking = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; go(); });
      place();
      if (canvas.animate) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease' }); // over the still picture
    }
    function give() {
      off = true;
      cancelAnimationFrame(going); going = 0;
      if (canvas) canvas.remove();
      if (sizes) { sizes.disconnect(); looking.disconnect(); }
    }
    const draw = () => art.draw(clock, [canvas.width, canvas.height]);
    function size() {
      if (off || !home || !home.clientWidth) return;
      const px = Math.min(root.devicePixelRatio || 1, 3);
      const w = Math.round(home.clientWidth * px), h = Math.round(home.clientHeight * px);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      draw();
    }
    const moving = () => !off && art && home && home.isConnected && seen && !document.hidden && !calm.matches && !(layer && !layer.hidden);
    function go() { if (!going && moving()) { last = 0; going = requestAnimationFrame(frame); } }
    function frame(now) {
      going = 0;
      if (!moving()) return;
      if (!last) last = now - EVERY;
      if (now - last >= EVERY - 4) { clock += Math.min(66, now - last); last = now; draw(); }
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
      } else if (other) draw();
      go();
    }
    const rest = () => { if (canvas) canvas.remove(); home = null; };
    return { place, go, rest };
  }

  const pictures = [
    picture('.page:not([hidden]) > .stage > .scene > i', silk, ['vendor/paper/noise.png']),
    picture('.page:not([hidden]) .veil', veil, ['vendor/paper/noise.png']),
  ];
  const go = () => pictures.forEach((x) => x.go());
  /** Puts the living pictures on the page that shows (they go with you from tab to tab), and starts or rests them; to
   *  call whenever the pages are drawn. */
  function place() {
    if (!layer && (layer = document.getElementById('layer'))) new MutationObserver(go).observe(layer, { attributes: true, attributeFilter: ['hidden'] });
    pictures.forEach((x) => x.place());
  }
  document.addEventListener('visibilitychange', go);
  if (calm.addEventListener) calm.addEventListener('change', () => { if (calm.matches) pictures.forEach((x) => x.rest()); else place(); });
  /** One still picture, as a data URL (tools/light.js): the page's for row 0, else the total's in that row's colours. */
  async function still(row, w, h) {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), gl = canvas.getContext('webgl2', { alpha: false });
    const art = (row ? veil : silk)(gl, [await load('vendor/paper/noise.png')]);
    if (row) { const home = document.body.appendChild(document.createElement('i')); home.style.setProperty('--light', row); art.wear(home); home.remove(); }
    gl.viewport(0, 0, w, h);
    art.draw(0, [w, h]);
    return canvas.toDataURL('image/webp', .86);
  }
  root.Light = { place, still };
})(window);
