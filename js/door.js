/*
 * The vault's door in three dimensions, for the lock (js/lock.js): the icon's door (js/vault.js), whose every part is a solid: a thick
 * door with a stepped plug and its bolts behind it, an arm that lies on it, round hinges, pivots and rods, and a wheel on a shaft. Its
 * colours are the drawing's own, laid on satin metal lit from the upper left, and each part throws its shadow on what is under it. Drawn with WebGL 2, only when
 * something changes: at rest it costs nothing. Its units are the icon's, from the door's middle: x right, y up, z toward you.
 */
(function (root) {
  'use strict';
  const V = root.Vault, TAU = Math.PI * 2, FAR = 1250; // how far away the eye is
  const FACE = 0, ARM = 14, ROD = 25, TURN = 54; // how high the door's face, the arm's, the rods' middle and the wheel's stand
  const HINGE = V.HINGE - V.X, AXIS = 6; // the line the door swings on: its x and its z
  const [STEEL, DARK, BRIGHT, GOLD, HOLE, PLUG] = [0, 1, 2, 3, 4, 5];

  // ---------------------------------------------------------------- solids: lists of [x, y, z, nx, ny, nz, metal]
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** Turned on a lathe: `profile` is [radius, height] from the foot's middle, out, up and back in, about `axis` from `at`. */
  function lathe(out, profile, at, axis, metal, smooth, parts = 72) {
    const a = unit(axis), u = unit(cross(Math.abs(a[1]) < .9 ? [0, 1, 0] : [1, 0, 0], a)), w = cross(a, u);
    const slope = profile.slice(1).map((p, i) => unit([p[1] - profile[i][1], profile[i][0] - p[0]]));
    const point = ([r, h], [nr, nh], t) => {
      const c = Math.cos(t), s = Math.sin(t), d = [0, 1, 2].map((k) => u[k] * c + w[k] * s);
      return [...[0, 1, 2].map((k) => at[k] + a[k] * h + d[k] * r), ...[0, 1, 2].map((k) => d[k] * nr + a[k] * nh), metal];
    };
    for (let i = 0; i < slope.length; i++) {
      const last = slope.length - 1, mid = (j) => (smooth ? unit([slope[(j + last) % slope.length][0] + slope[j % slope.length][0], slope[(j + last) % slope.length][1] + slope[j % slope.length][1]]) : slope[i]);
      const [n0, n1] = [mid(i), mid(i + 1)];
      for (let k = 0; k < parts; k++) {
        const t = k / parts * TAU, t2 = (k + 1) / parts * TAU, q = [point(profile[i], n0, t), point(profile[i + 1], n1, t), point(profile[i + 1], n1, t2), point(profile[i], n0, t2)];
        out.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
      }
    }
  }
  /** A round bar with eased edges, `r` thick, from one point to another. */
  function bar(out, from, to, r, metal, ease = Math.min(3, r / 3)) {
    const d = to.map((x, i) => x - from[i]), l = Math.hypot(...d), e = ease;
    lathe(out, [[0, 0], [r - e, 0], [r - e * .3, e * .3], [r, e], [r, l - e], [r - e * .3, l - e * .3], [r - e, l], [0, l]], from, d, metal, false, r > 40 ? 128 : 40);
  }
  const ring = (out, R, r, z, metal) => lathe(out, Array.from({ length: 21 }, (_, i) => [R - r * Math.cos(i / 20 * TAU), -r * Math.sin(i / 20 * TAU)]), [0, 0, z], [0, 0, 1], metal, true, 120);
  /** An outline moved outwards by `d`, its corners kept sharp. */
  function grow(p, d) {
    return p.map((b, i) => {
      const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], n = (q, r) => { const [x, y] = unit([r[0] - q[0], r[1] - q[1]]); return [y, -x]; };
      const [m, k] = [n(a, b), n(b, c)], s = d / (1 + m[0] * k[0] + m[1] * k[1]);
      return [b[0] + (m[0] + k[0]) * s, b[1] + (m[1] + k[1]) * s];
    });
  }
  /** A flat outline (counter-clockwise) in triangles. */
  function flat(p) {
    const left = p.map((_, i) => i), out = [], turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    while (left.length > 2) {
      const i = left.findIndex((_, k) => {
        const [a, b, c] = [left[(k + left.length - 1) % left.length], left[k], left[(k + 1) % left.length]].map((j) => p[j]);
        return turn(a, b, c) > 0 && !left.some((j) => ![a, b, c].includes(p[j]) && turn(a, b, p[j]) >= 0 && turn(b, c, p[j]) >= 0 && turn(c, a, p[j]) >= 0);
      });
      if (i < 0) break;
      out.push(left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]);
      left.splice(i, 1);
    }
    return out;
  }
  /** An outline cut out of a plate between two heights, its upper edge eased. */
  function plate(out, p, low, high, metal, ease) {
    const inner = grow(p, -ease), n = p.length;
    for (const i of flat(inner)) out.push(...inner[i], high, 0, 0, 1, metal);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [x, y] = unit([p[j][0] - p[i][0], p[j][1] - p[i][1]]), side = [y, -x, 0], lean = unit([y, -x, 1]);
      const quad = (a, b, c, d, no) => { for (const q of [a, b, c, a, c, d]) out.push(...q, ...no, metal); };
      quad([...p[i], low], [...p[j], low], [...p[j], high - ease], [...p[i], high - ease], side);
      quad([...p[i], high - ease], [...p[j], high - ease], [...inner[j], high], [...inner[i], high], lean);
    }
  }
  const outline = () => { // the arm's, from its path in js/vault.js (straight lines only)
    const p = [];
    let x = 0, y = 0;
    for (const [, c, rest] of V.ARM.matchAll(/([MHVL])([\d. ]+)/g)) {
      const v = rest.trim().split(' ').map(Number);
      if (c === 'H') x = v[0]; else if (c === 'V') y = v[0]; else [x, y] = v;
      p.push([x - V.X, V.Y - y]);
    }
    const area = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0);
    return grow(area > 0 ? p : p.reverse(), 4);
  };
  /** A hinge or a pivot: two barrels, one on the other, a hair apart. */
  const barrels = (out, list, z) => list.forEach(([x, y, w, h]) => {
    const top = V.Y - y, r = w / 2;
    bar(out, [x - V.X, top - h, z], [x - V.X, top - h / 2 - 1.5, z], r, BRIGHT, 4);
    bar(out, [x - V.X, top - h / 2 + 1.5, z], [x - V.X, top, z], r, BRIGHT, 4);
    bar(out, [x - V.X, top - h / 2 - 3, z], [x - V.X, top - h / 2 + 3, z], r - 4, HOLE, 0);
  });
  function solids() {
    const parts = { hinges: [], door: [], wheel: [], rods: [[], [], []], bolts: [] }, R = V.DOOR;
    barrels(parts.hinges, V.HINGES, AXIS);
    lathe(parts.door, [[0, -64], [128, -64], [134, -58], [134, -30], [R - 5, -30], [R, -25], [R, -6], [R - 2, -2], [R - 6, FACE], [0, FACE]], [0, 0, 0], [0, 0, 1], STEEL, false, 160);
    plate(parts.door, outline(), FACE, ARM, DARK, 3);
    barrels(parts.door, V.PIVOTS, 20);
    V.RODS.forEach((turn, i) => {
      const a = -turn * Math.PI / 180, at = (r) => [r * Math.cos(a), r * Math.sin(a), ROD], out = parts.rods[i];
      bar(out, at(8), at(turn === 180 ? 158 : V.REACH), 7.5, BRIGHT);
      if (turn !== 180) { bar(out, at(V.REACH - 32), at(V.REACH - 6), 13, BRIGHT); bar(out, at(V.REACH - 10), at(V.REACH + 14), 18, BRIGHT, 4); }
    });
    for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * TAU, at = (r) => [r * Math.cos(a), r * Math.sin(a), -46]; bar(parts.bolts, at(110), at(150), 9, BRIGHT); }
    const w = parts.wheel;
    ring(w, V.WHEEL, V.RIM / 2 + .5, TURN, GOLD);
    for (let i = 0; i < V.SPOKES; i++) { const a = (30 + i * 360 / V.SPOKES) * Math.PI / 180; bar(w, [0, 0, TURN], [V.WHEEL * Math.cos(a), V.WHEEL * Math.sin(a), TURN], 5.6, GOLD, 0); }
    lathe(w, [[0, 0], [9, 0], [9, 28], [19, 32], [20, 36], [20, 44], [17, 49], [10, 52], [0, 52]], [0, 0, ARM - 2], [0, 0, 1], GOLD, false, 60);
    lathe(w, [[7, 0], [7, .6], [0, .6]], [0, 0, ARM + 50], [0, 0, 1], HOLE, false, 40);
    return parts;
  }

  // ---------------------------------------------------------------- the light on them
  const rgb = (c) => `vec3(${[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;
  const VERTEX = `#version 300 es
    in vec3 at, no; in float metal; uniform mat4 place; uniform vec2 view; out vec3 world, way, own; flat out float stuff;
    void main() {
      vec4 w = place * vec4(at, 1.); world = w.xyz; way = mat3(place) * no; own = at; stuff = metal;
      float d = ${FAR}. - w.z; // the eye looks straight at the door's middle
      gl_Position = vec4(w.xy * ${FAR}. / view.x, (d - ${FAR}.) / 700. * d, d);
    }`;
  const FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 world, way, own; flat in float stuff; out vec4 o;
    uniform vec2 arm[24]; uniform int corners; uniform float red, group, open; uniform vec3 pull; // group: 1 the door itself; pull: how far each rod is drawn back
    float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
    float rod(vec2 p, float turn, float from, float to, float r) { vec2 a = vec2(cos(turn), -sin(turn)); float k = clamp(dot(p, a), from, to); return length(p - a * k) - r; }
    float plate(vec2 p) {
      float d = 1e9, s = 1.;
      for (int i = 0, j = corners - 1; i < corners; j = i++) {
        vec2 e = arm[j] - arm[i], w = p - arm[i], b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(b, b));
        bvec3 c = bvec3(p.y >= arm[i].y, p.y < arm[j].y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s;
      }
      return s * sqrt(d);
    }
    float under(float d, float high) { return 1. - .52 * (1. - smoothstep(-.35 * high, .75 * high + 2., d)); } // what a thing so high above leaves of the light
    float shade(vec2 p, float z) { // the light falls from the upper left, so a shadow lies lower the higher its thing is
      vec2 l = vec2(-.16, .42); float s = 1., h;
      h = ${TURN}. - z; { vec2 q = p + l * h; s *= under(abs(length(q) - ${V.WHEEL}.) - 8., h * .55); s *= under(length(q) - 19., h * .6); }
      h = ${ROD}. - z; { vec2 q = p + l * h; float r = rod(q, ${(V.RODS[0] * Math.PI / 180).toFixed(4)}, 10., 118. - pull.x, 7.); r = min(r, rod(q, ${(V.RODS[0] * Math.PI / 180).toFixed(4)}, 124. - pull.x, 140. - pull.x, 17.));
        r = min(r, rod(q, ${(V.RODS[1] * Math.PI / 180).toFixed(4)}, 10., 118. - pull.y, 7.)); r = min(r, rod(q, ${(V.RODS[1] * Math.PI / 180).toFixed(4)}, 124. - pull.y, 140. - pull.y, 17.)); r = min(r, rod(q, 3.14159, 10., 152. - pull.z, 7.)); s *= under(r, h * .7); }
      { vec2 q = p + l * 12.; s *= under(min(box(q, vec2(0., 118.), vec2(19., 49.)), box(q, vec2(0., -118.), vec2(19., 49.))), 14.); s *= under(min(box(q, vec2(${HINGE}., 104.), vec2(21., 51.)), box(q, vec2(${HINGE}., -104.), vec2(21., 51.))) + 60. * open, 14.); }
      if (z < ${ARM - 2}.) s *= under(plate(p + l * 14.), 12.);
      return s;
    }
    // the drawing's own blends (js/vault.js): four colours along a line
    vec3 along(float u, vec4 at, vec3 a, vec3 b, vec3 c, vec3 d) { return u < at.y ? mix(a, b, clamp((u - at.x) / (at.y - at.x), 0., 1.)) : u < at.z ? mix(b, c, (u - at.y) / (at.z - at.y)) : mix(c, d, clamp((u - at.z) / (at.w - at.z), 0., 1.)); }
    float line(vec2 p, vec2 a, vec2 b) { a = vec2(a.x - ${V.X}., ${V.Y}. - a.y); b = vec2(b.x - ${V.X}., ${V.Y}. - b.y); return dot(p - a, b - a) / dot(b - a, b - a); }
    void main() {
      vec3 n = normalize(way), glow = vec3(0.), c; int m = int(stuff + .5);
      float round = .5 + .52 * clamp(4. * dot(n.xy, vec2(.707, -.707)), -1., 1.) * length(n.xy), lit = 1., front = smoothstep(-.1, .95, n.z), slide = n.x * .55; // where on a round bar; how much it faces us; the light slides over the door as it swings
      vec3 steel = along(round, vec4(0., .32, .62, 1.), ${rgb('#6F9079')}, ${rgb('#FFFFFF')}, ${rgb('#CFE0D3')}, ${rgb('#5C7C66')});
      bool face = group > .5 && m == ${STEEL} && own.z > -.5 && own.z < .5;
      if (face) {
        float groove = abs(length(own.xy) - ${V.DOOR - 19}.);
        c = along(line(own.xy, vec2(150., 90.), vec2(400., 420.)) + slide, vec4(0., .45, .6, 1.), ${rgb('#FFFFFF')}, ${rgb('#E6F1E8')}, ${rgb('#F8FCF9')}, ${rgb('#B9D3BF')});
        c = mix(${rgb('#8FB199')}, c, smoothstep(1.4, 2.6, groove)) * mix(vec3(.46, .60, .52), vec3(1.), front); // a groove all round
        lit = shade(own.xy, 0.);
        float red1 = red * exp(-pow(groove / 4.6, 4.));
        c = mix(c, vec3(.06, .01, .02), red1); glow = vec3(.86, .22, .30) * red1; // the groove alone lights red
      } else if (m == ${DARK}) {
        c = along(line(own.xy, vec2(100., 120.), vec2(270., 400.)) + slide, vec4(0., .45, .65, 1.), ${rgb('#A9C4B0')}, ${rgb('#7D9C87')}, ${rgb('#9DBAA5')}, ${rgb('#5F7F6A')});
        c *= way.z > .9 || front > .9 ? 1. : mix(.58, 1.22, clamp(.5 + .6 * dot(n, vec3(-.5, .72, .3)), 0., 1.)); // its eased edge: light above, dark below
        c *= mix(.68, 1., front); lit = shade(own.xy, own.z);
      } else if (m == ${GOLD}) {
        float bar = 1. - smoothstep(48., 54., length(own.xy)); // the spokes are lit across, as bars; the rim and the hub as the drawing's disc, and round
        vec3 disc = along(line(world.xy, vec2(170., 160.), vec2(340., 350.)), vec4(0., .45, .62, 1.), ${rgb('#FFDC8A')}, ${rgb('#E0A63A')}, ${rgb('#F6CC72')}, ${rgb('#9A650F')});
        vec3 spoke = along(round, vec4(0., .35, .7, 1.), ${rgb('#A66E12')}, ${rgb('#FFE09A')}, ${rgb('#D09E45')}, ${rgb('#9A650F')});
        float up = dot(n, normalize(vec3(-.42, .62, .66)));
        disc = disc * mix(.56, 1.04, smoothstep(-.5, .8, up)) + vec3(.06, .08, .11) * smoothstep(.84, 1., up);
        c = mix(disc, spoke, length(own.xy) < 21. ? 0. : bar);
      } else if (m == ${HOLE}) c = own.z > 50. ? ${rgb('#7A500C')} : ${rgb('#4C6656')};
      else c = mix(steel, steel * vec3(.74, .86, .79), m == ${STEEL} && own.z < -1. ? 1. : 0.);
      if (m == ${STEEL} && own.z < -29.) c = mix(c, ${rgb('#8FB199')}, .5) * .86; // the plug, that the wall holds
      o = vec4(c * mix(vec3(.30, .42, .35), vec3(1.), lit) + glow, 1.);
    }`;

  const turnZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
  const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + i % 4] * b[(i >> 2) * 4 + k], 0));
  const swung = (t) => { const c = Math.cos(t), s = Math.sin(t); return times(times(shift(HINGE, 0, AXIS), [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]), shift(-HINGE, 0, -AXIS)); };

  /** Draws the door on `canvas`, a square `across` units wide; null where the phone can't. `show` takes the wheel's turn and the door's swing (radians),
   *  how far the rods are drawn back (units) and how red its groove is (0 to 1). */
  function make(canvas, across) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
    ['at', 'no', 'metal'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const at = (n) => gl.getUniformLocation(prog, n), u = Object.fromEntries(['place', 'view', 'red', 'group', 'open', 'pull', 'corners', 'arm'].map((n) => [n, at(n)]));
    const s = solids(), all = [], runs = {};
    const add = (name, list) => { runs[name] = [all.length / 7, list.length / 7]; for (const x of list) all.push(x); };
    add('hinges', s.hinges); add('door', s.door); add('bolts', s.bolts); add('wheel', s.wheel); s.rods.forEach((r, i) => add('rod' + i, r));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [1, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from); });
    const p = outline();
    gl.uniform1i(u.corners, p.length); gl.uniform2fv(u.arm, new Float32Array(p.flat()));
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
    let now = { turn: 0, swing: 0, back: 0, red: 0 };
    function show(next) {
      now = { ...now, ...next };
      const w = Math.round(canvas.clientWidth * Math.min(root.devicePixelRatio || 1, 3));
      if (!w || gl.isContextLost()) return;
      if (canvas.width !== w) canvas.width = canvas.height = w;
      gl.viewport(0, 0, w, w); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.view, across / 2, across / 2); gl.uniform1f(u.red, now.red); gl.uniform1f(u.open, Math.min(1, Math.abs(now.swing) * 4)); gl.uniform3f(u.pull, now.back, now.back, now.back);
      const draw = (name, place, group) => { gl.uniformMatrix4fv(u.place, false, place); gl.uniform1f(u.group, group); gl.drawArrays(gl.TRIANGLES, ...runs[name]); };
      const door = swung(now.swing);
      draw('hinges', shift(0, 0, 0), 0);
      draw('door', door, 1);
      const s = 1 - now.back / 420; // drawn in with the rods
      draw('bolts', times(door, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 0);
      V.RODS.forEach((t, i) => { const a = -t * Math.PI / 180; draw('rod' + i, times(door, shift(-now.back * Math.cos(a), -now.back * Math.sin(a), 0)), 0); });
      draw('wheel', times(door, turnZ(now.turn)), 0);
    }
    return { show };
  }
  root.Door = { make };
})(window);
