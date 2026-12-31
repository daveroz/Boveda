/*
 * The way in: a picture of the vault as the eye goes through its door falls to grain, and the same grains gather into the page. Each
 * grain is a small tile of the vault's picture that ends as a small tile of the page's, so the first moment is the vault itself and
 * the last one the page itself. The brightest of the one become the brightest of the other: the steel becomes the silk and the words.
 *   Grain.page(css)     a picture of the page as it stands behind the lock, drawn by the browser from its own markup; `css` for what it leaves out
 *   Grain.make(canvas)  the grains; null where the phone can't
 */
(function (root) {
  'use strict';
  const doc = root.document, px = () => Math.min(root.devicePixelRatio || 1, 3);

  // ---------------------------------------------------------------- the page's picture
  let sheet = null; // the styles, with the typefaces in them: a picture may not fetch anything
  const inside = (blob) => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result); r.onerror = no; r.readAsDataURL(blob); });
  async function styles() {
    const link = doc.querySelector('link[rel=stylesheet]'), text = await (await fetch(link.href)).text(), used = new Set();
    await doc.fonts.ready;
    doc.fonts.forEach((f) => { if (f.status === 'loaded') used.add(f.family.replace(/["']/g, '') + f.weight); });
    const faces = [];
    const rest = text.replace(/@font-face\s*\{[^}]*\}/g, (face) => { faces.push(face); return ''; });
    const own = await Promise.all(faces.map(async (face) => {
      if (!used.has(/font-family:\s*['"]?([^'";]+)/.exec(face)[1] + /font-weight:\s*(\d+)/.exec(face)[1])) return '';
      for (const [whole, path] of face.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
        try { const got = await fetch(new URL(path, link.href)); if (got.ok) return face.replace(whole, `url(${await inside(await got.blob())})`); } catch (e) { /* the next one */ }
      }
      return face; // one of the phone's own
    }));
    return own.join('\n') + rest;
  }
  /** The page's silk, where it is now, on a canvas with `k` dots to the page's pixel. */
  function silk(pen, k) {
    let it = null;
    root.Light.drawn((canvas) => { // just drawn, as a living picture can only be copied then
      const scene = canvas.closest('.scene');
      if (!scene) return;
      const at = canvas.getBoundingClientRect(), in2 = scene.getBoundingClientRect();
      pen.save(); pen.beginPath(); pen.rect(in2.left * k, in2.top * k, in2.width * k, in2.height * k); pen.clip();
      pen.drawImage(canvas, at.left * k, at.top * k, at.width * k, at.height * k);
      pen.restore(); it = canvas;
    });
    return it;
  }
  /** The page as it is on the screen now but for the lock and what `without` hides, on a canvas of the screen's own pixels. */
  async function page(without) {
    sheet = sheet || styles().catch((e) => { sheet = null; throw e; });
    const css = await sheet, W = root.innerWidth, H = root.innerHeight, k = px(), out = Object.assign(doc.createElement('canvas'), { width: Math.round(W * k), height: Math.round(H * k) }), pen = out.getContext('2d');
    pen.fillStyle = getComputedStyle(doc.body).backgroundColor; pen.fillRect(0, 0, out.width, out.height);
    const html = doc.documentElement.cloneNode(false), body = doc.body.cloneNode(false), drawn = [];
    html.classList.remove('locked', 'unseen');
    for (const part of doc.body.children) if (part.id !== 'lock' && part.tagName !== 'SCRIPT') body.append(part.cloneNode(true));
    const real = doc.querySelectorAll('body > :not(#lock) canvas'), copies = body.querySelectorAll('canvas');
    drawn.push(silk(pen, k));
    const copy = (canvas) => { const to = copies[Array.prototype.indexOf.call(real, canvas)]; if (to && canvas.width) { to.style.cssText += `;display:block;background:url(${canvas.toDataURL()}) 0 0 / 100% 100%`; drawn.push(canvas); } };
    root.Light.drawn((canvas) => { if (!drawn.includes(canvas) && canvas.isConnected) copy(canvas); });
    real.forEach((canvas) => { if (!drawn.includes(canvas) && canvas.closest('.page:not([hidden])')) copy(canvas); });
    html.append(body);
    html.style.cssText += `;display:block;position:relative;width:${W}px;height:${H}px;overflow:hidden;background:none`;
    body.style.cssText += `;background:none;position:absolute;left:0;width:${W}px;top:${-root.scrollY}px`;
    const more = '.scene { background: none !important; } .scene i { visibility: hidden; animation: none !important; } .page-shade i:not(:last-child) { display: none; }' + (without || '');
    const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="${(doc.documentElement.getAttribute('style') || '').replace(/"/g, "'").replace(/&/g, '&amp;')}"><style>${(css + more).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style><foreignObject width="${W}" height="${H}">${new XMLSerializer().serializeToString(html)}</foreignObject></svg>`;
    const picture = new Image(out.width, out.height);
    picture.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    await picture.decode();
    pen.drawImage(picture, 0, 0, out.width, out.height);
    return out;
  }

  // ---------------------------------------------------------------- which grain goes where
  /** How bright each tile of a picture is, 0 to 255. */
  function brights(picture, cols, rows, tile) {
    const small = Object.assign(doc.createElement('canvas'), { width: cols, height: rows }), pen = small.getContext('2d', { willReadFrequently: true });
    pen.drawImage(picture, 0, 0, picture.width / tile, picture.height / tile);
    const d = pen.getImageData(0, 0, cols, rows).data, out = new Float32Array(cols * rows);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    return out;
  }
  const BANDS = 24;
  /** The tiles from dark to bright, in bands of as many; within a band, the way they lie around (x, y), so that they stream outwards and don't cross. */
  function ranked(bright, cols, x, y) {
    const n = bright.length, key = new Float64Array(n), order = new Uint32Array(n);
    // one number each: what it is sorted by, with the tile in its last places
    const sort = (from, to) => { const part = key.subarray(from, to); part.sort(); for (let i = from; i < to; i++) order[i] = key[i] % 1048576; };
    for (let i = 0; i < n; i++) key[i] = Math.floor((bright[i] + Math.random() * 3) * 64) * 1048576 + i;
    sort(0, n);
    for (let b = 0; b < BANDS; b++) {
      const from = Math.floor(b * n / BANDS), to = Math.floor((b + 1) * n / BANDS);
      for (let i = from; i < to; i++) { const t = order[i], a = Math.atan2(Math.floor(t / cols) - y, t % cols - x) + Math.PI + Math.random() * .5; key[i] = Math.floor(a * 10000) * 1048576 + t; }
      sort(from, to);
    }
    return order;
  }

  // ---------------------------------------------------------------- the grains
  const VERTEX = `#version 300 es
    precision highp float;
    in float from; uniform float t, tile, cols; uniform vec2 size, over, door; // the picture's size and the tiles', in dots
    flat out vec2 was, will; flat out float e, air, glint, gold;
    float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    vec2 cell(float i) { return vec2(mod(i, cols), floor(i / cols)) * tile; }
    void main() {
      float me = float(gl_VertexID), a = hash(me * .013 + 1.), b = hash(me * .017 + 5.);
      was = cell(from); will = cell(me);
      float wait = .20 * a, x = clamp((t - wait) / (1. - .20), 0., 1.);
      e = x < .5 ? 4. * x * x * x : 1. - pow(2. - 2. * x, 3.) / 2.;
      air = sin(3.14159 * e) * step(.0001, t) * step(t, .9999);
      float go = 1. + .95 * t + .8 * t * t; // the eye keeps going in
      vec2 start = door + (was + tile * .5 - door) * go, end = will + tile * .5;
      vec2 p = mix(start, end, e), q = p / size.x * 5.;
      p += air * size.x * (.055 + .05 * b) * vec2(sin(q.y * 1.7 + a * 1.4 + t * 3.) + .5 * sin(q.x * 2.3 + 2.), cos(q.x * 1.5 + b * 1.4 - t * 2.) + .5 * sin(q.y * 2.9)); // the air they go through
      gl_PointSize = tile * mix(go, 1., e) * mix(1., .62 + .8 * b * b * b, air);
      glint = step(.86, b) * air; gold = step(.55, a);
      gl_Position = vec4(p.x / over.x * 2. - 1., 1. - p.y / over.y * 2., 0., 1.);
    }`;
  const FRAGMENT = `#version 300 es
    precision highp float;
    uniform sampler2D vault, page; uniform float tile; flat in vec2 was, will; flat in float e, air, glint, gold; out vec4 o;
    void main() {
      vec2 c = gl_PointCoord - .5;
      if (length(c) > mix(.75, .5, min(1., air * 3.))) discard; // a tile at rest, a grain on its way
      ivec2 in2 = ivec2(min(gl_PointCoord * tile, tile - 1.));
      vec3 one = texelFetch(vault, ivec2(was) + in2, 0).rgb, two = texelFetch(page, ivec2(will) + in2, 0).rgb;
      vec3 col = mix(one, two, smoothstep(.25, .9, e));
      col += mix(vec3(.18, .46, .31), vec3(.88, .68, .30), gold) * glint * (.10 + .6 * max(col.g, col.r)); // some catch the silk's light
      o = vec4(col, 1.);
    }`;
  function make(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
    gl.bindAttribLocation(prog, 0, 'from');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const u = (n) => gl.getUniformLocation(prog, n), time = u('t');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.enableVertexAttribArray(0);
    ['vault', 'page'].forEach((n, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u(n), i);
      for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    });
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); // where two meet the brighter shows: a dark one never hides a light one
    gl.clearColor(0, 0, 0, 1);
    let n = 0;
    return {
      /** Takes the two pictures, of one size, and the doorway's middle in their dots. */
      load(vault, page, x, y) {
        const w = page.width, h = page.height, tile = Math.max(Math.round(1.5 * px()), Math.ceil(Math.sqrt(w * h / 150000))), cols = Math.ceil(w / tile), rows = Math.ceil(h / tile);
        const one = ranked(brights(vault, cols, rows, tile), cols, x / tile, y / tile), two = ranked(brights(page, cols, rows, tile), cols, x / tile, y / tile), from = new Float32Array(cols * rows);
        for (let i = 0; i < from.length; i++) from[two[i]] = one[i];
        canvas.width = w; canvas.height = h;
        gl.viewport(0, h - rows * tile, cols * tile, rows * tile); // whole tiles, past the edge if need be
        gl.bufferData(gl.ARRAY_BUFFER, from, gl.STATIC_DRAW); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
        [vault, page].forEach((picture, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); });
        gl.uniform1f(u('tile'), tile); gl.uniform1f(u('cols'), cols); gl.uniform2f(u('size'), w, h); gl.uniform2f(u('over'), cols * tile, rows * tile); gl.uniform2f(u('door'), x, y);
        n = from.length;
        this.show(0);
      },
      /** From the vault (0) to the page (1). */
      show(t) {
        if (!n || gl.isContextLost()) return;
        gl.uniform1f(time, t); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, n);
      },
    };
  }
  root.Grain = { page, silk, make };
})(window);
