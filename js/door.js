/*
 * The vault's door in three dimensions, for the lock (js/lock.js): the icon's door (js/vault.js), whose every part is a solid: a frame in
 * the wall lined with bronze, a thick door with a stepped plug, a heavy arm on hinges, rods that run through blocks on the door into catches on the frame, and a wheel. Steel and
 * gold reflect one light from the upper left, and each part throws its shadow on what is under it. Drawn with WebGL 2, only when
 * something changes: at rest it costs nothing. Under the lock's lamp each part shows what it is made of: a door turned on a lathe, its arm of
 * the same steel brushed straight, machined bars and a polished brass wheel. Its units are the icon's, from the door's middle: x right, y up, z toward you.
 */
(function (root) {
  'use strict';
  const V = root.Vault, TAU = Math.PI * 2, FAR = 1250; // how far away the eye is
  const FACE = 0, ARM = 21, ROD = 12, TURN = 42, RIM = 3; // how high the door's face, the arm's, the rods' middle, the wheel's and the frame's stand
  const HINGE = V.HINGE - V.X, AXIS = 12, SQUARE = 420; // the line the door swings on: its x and its z
  const [STEEL, ARMS, BRIGHT, GOLD, HOLE, PLATE, LIP] = [0, 1, 2, 3, 4, 5, 6];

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
      const j = (i + 1) % n, [x, y] = unit([p[j][0] - p[i][0], p[j][1] - p[i][1]]), own = [y, -x];
      const at = (k) => { // round where the outline is: its corner's lean is between its two sides'
        const a = p[(k + n - 1) % n], b = p[k], c = p[(k + 1) % n], [u, v] = [unit([b[0] - a[0], b[1] - a[1]]), unit([c[0] - b[0], c[1] - b[1]])];
        return u[0] * v[0] + u[1] * v[1] > .9 ? unit([u[1] + v[1], -u[0] - v[0]]) : own;
      };
      const [a, b] = [at(i), at(j)], quad = (list) => { for (const k of [0, 1, 2, 0, 2, 3]) out.push(...list[k][0], ...list[k][1], metal); };
      quad([[[...p[i], low], [...a, 0]], [[...p[j], low], [...b, 0]], [[...p[j], high - ease], [...b, 0]], [[...p[i], high - ease], [...a, 0]]]);
      quad([[[...p[i], high - ease], unit([...a, 1])], [[...p[j], high - ease], unit([...b, 1])], [[...inner[j], high], unit([...b, 1])], [[...inner[i], high], unit([...a, 1])]]);
    }
  }
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0);
  const about = (p) => (area(p) > 0 ? p : p.slice().reverse()); // counter-clockwise
  /** A hinge or a pivot: barrels one on the other, a hair apart, with a stepped cap at each end. */
  const barrels = (out, list, z) => list.forEach(([x, y, w, h]) => {
    const top = V.Y - y, r = w / 2, on = (a, b, thick, metal, ease) => bar(out, [x - V.X, a, z], [x - V.X, b, z], thick, metal, ease);
    const above = list.some((b) => b[0] === x && b[1] + b[3] === y), below = list.some((b) => b[0] === x && b[1] === y + h);
    on(top - h + .8, top - .8, r, BRIGHT, 2.5);
    if (above) on(top - 3, top + 3, r - 2.5, HOLE, 0); else { on(top - 1, top + 1.8, r - 2, BRIGHT, .8); on(top + 1.5, top + 3.6, r - 5, BRIGHT, 1); }
    if (!below) { on(top - h - 1.8, top - h + 1, r - 2, BRIGHT, .8); on(top - h - 3.6, top - h - 1.5, r - 5, BRIGHT, 1); }
  });
  /** A block: along a line at so many radians from the door's middle, from one distance to another, and so far to its sides. */
  function block(out, turn, [from, to], [left, right], low, high, metal, ease = 1.2) {
    const c = Math.cos(turn), s = Math.sin(turn);
    plate(out, [[from, left], [to, left], [to, right], [from, right]].map(([a, b]) => [a * c - b * s, a * s + b * c]), low, high, metal, ease);
  }
  // The works on the door's other side: bolts all round its edge, each pushed by a link from one plate that the wheel turns.
  const WORKS = { n: 24, r: 7, z: 35, out: 143, pin: 86, crank: 56, lean: .55, pull: .45 }; // how many, thickness, depth; where a bolt ends and where its link holds it; the plate's own pins, how far behind the bolt's; how far a bolt goes for each unit of the rods
  WORKS.link = Math.hypot(WORKS.pin - WORKS.crank * Math.cos(WORKS.lean), WORKS.crank * Math.sin(WORKS.lean));
  const nut = (out, x, y, z) => { lathe(out, [[0, 0], [3.4, 0], [3.4, 2.4], [2.6, 3], [0, 3]], [x, y, z], [0, 0, 1], BRIGHT, false, 6); lathe(out, [[1.7, 0], [1.7, 1.4], [0, 2]], [x, y, z + 3], [0, 0, 1], BRIGHT, false, 14); };
  function solids() {
    const parts = { frame: [], hinges: [], door: [], wheel: [], rods: [[], [], []], bolt: [], link: [], crank: [], back: [] }, R = V.DOOR, [IN, OUT] = V.RING, f = parts.frame, d = parts.door, w = parts.wheel;
    lathe(f, [[OUT, -8], [OUT, RIM - 2], [OUT - 2, RIM], [IN + 1.5, RIM], [IN, RIM - 1.5]], [0, 0, 0], [0, 0, 1], STEEL, false, 160);
lathe(f, [[IN, RIM - 1.5], [IN - 1, -9], [IN - 6, -12], [IN - 7, -16]], [0, 0, 0], [0, 0, 1], LIP, false, 160);
    lathe(f, [[IN - 7, -16], [IN - 10.5, -18], [IN - 10.5, -52], [IN - 16, -54], [IN - 16, -84]], [0, 0, 0], [0, 0, 1], STEEL, false, 160); // the way in, stepped as the door is
    for (let i = 0; i < WORKS.n; i++) { // where the bolts go in
      const a = i / WORKS.n * TAU, c = Math.cos(a), n = Math.sin(a), q = IN - 10.4;
      lathe(f, [[WORKS.r + 2.6, -.8], [WORKS.r + 1.4, .9], [WORKS.r + .6, .9]], [q * c, q * n, -WORKS.z], [-c, -n, 0], BRIGHT, false, 24); lathe(f, [[WORKS.r + .8, .7], [0, .7]], [q * c, q * n, -WORKS.z], [-c, -n, 0], HOLE, false, 24);
    }
    barrels(parts.hinges, V.HINGES, AXIS);
    for (const side of [-1, 1]) { // what holds the hinges on the wall
      const y = [146, 164].map((v) => v * side).sort((a, b) => a - b);
      block(parts.hinges, 0, [HINGE, HINGE + 29], y, -6, 6, PLATE); block(parts.hinges, 0, [HINGE, HINGE + 17], y, 5, 15, PLATE, 3);
      for (const v of [150, 160]) nut(parts.hinges, HINGE + 23, v * side, 6);
    }
    lathe(d, [[126, -66], [126, -54], [127, -52], [R - 5, -51], [R - 5, -17], [R - 4, -15], [R, -14], [R, -2], [R - 2, FACE], [0, FACE]], [0, 0, 0], [0, 0, 1], STEEL, false, 160);
    plate(d, about(V.YOKED), FACE, ARM, ARMS, 2);
    barrels(d, V.PIVOTS, AXIS);
    for (const [x, y] of V.PLATES) block(d, 0, [x - 19, x + 19], [y - 13, y + 13], FACE, 4, PLATE);
    for (const [x, y] of V.BOLTS) nut(d, x, y, 4);
    V.RODS.forEach((turn, i) => {
      const a = -turn * Math.PI / 180, at = (r) => [r * Math.cos(a), r * Math.sin(a), ROD];
      bar(parts.rods[i], at(8), at(V.REACH), V.ROD / 2, BRIGHT);
      bar(d, at(V.BASE - 4), at(V.BASE + 5), V.ROD / 2 + 2.4, PLATE, 1.2); // where it comes out of the hub
      block(d, a, V.GUIDE, [-9, 9], FACE, 21, PLATE, 1.6); // on the door
      block(d, a, [V.GUIDE[0] - 7, V.GUIDE[0] + 4], [-19, 19], FACE, 3.5, PLATE);
      for (const t of [-14.5, 14.5]) nut(d, (V.GUIDE[0] - 1.5) * Math.cos(a) - t * Math.sin(a), (V.GUIDE[0] - 1.5) * Math.sin(a) + t * Math.cos(a), 3.5);
      block(f, a, V.CATCH, [-13, 13], RIM, 6, PLATE); // on the frame: a fork that the rod's end lies in
      block(f, a, V.CATCH, [-13, -5.5], 5, 21, PLATE, 1.6); block(f, a, V.CATCH, [5.5, 13], 5, 21, PLATE, 1.6);
    });
    lathe(d, [[V.BASE, 0], [V.BASE, 20], [V.BASE - 2, 22], [0, 22]], [0, 0, 0], [0, 0, 1], PLATE, false, 72);
    ring(w, V.WHEEL, V.RIM / 2, TURN, GOLD);
    lathe(w, [[0, 0], [V.HUB, 0], [V.HUB, 21], [V.HUB - 1.5, 22.5], [18.6, 22.5], [17.8, 21], [0, 21]], [0, 0, 22], [0, 0, 1], GOLD, false, 72);
    lathe(w, [[5.5, 0], [5.5, 3], [4.5, 4], [2.4, 4], [2, 3.2], [0, 3.2]], [0, 0, 43], [0, 0, 1], GOLD, false, 30);
    for (let i = 0; i < V.SPOKES; i++) { // flat arms, wide at the hub
      const a = -(V.TILT + i * 360 / V.SPOKES) * Math.PI / 180, c = Math.cos(a), n = Math.sin(a);
      plate(w, [[V.HUB - 1, -5.5], [V.WHEEL, -2.6], [V.WHEEL, 2.6], [V.HUB - 1, 5.5]].map(([x, y]) => [x * c - y * n, x * n + y * c]), TURN - 3, TURN + 1, GOLD, 1.2);
    }
    // the other side, drawn as if it were the front: heights are depths here
    const k = parts.back, spot = (out, m, from, step, do1) => { for (let i = 0; i < m; i++) { const a = (i + from) / m * TAU; do1(step * Math.cos(a), step * Math.sin(a), a); } }, hoop = (out, a, b, low, high, metal) => lathe(out, [[a, low], [a, high - 1.5], [a - 1.5, high], [b + 1.5, high], [b, high - 1.5], [b, low]], [0, 0, 0], [0, 0, 1], metal, false, 120);
    lathe(k, [[126, 20], [0, 20]], [0, 0, 0], [0, 0, 1], STEEL, false, 120);
    hoop(k, 126, 112, 20, 66, STEEL); hoop(k, 103, 92, 43, 50, STEEL); hoop(k, 47, 39, 40, 58, STEEL);
    spot(k, 12, .5, 119, (x, y) => nut(k, x, y, 66)); spot(k, WORKS.n, .5, 97.5, (x, y) => nut(k, x, y, 50));
    lathe(k, [[39, 48], [0, 48]], [0, 0, 0], [0, 0, 1], PLATE, false, 80);
    for (const x of [-1, 1]) for (const y of [-1, 1]) block(k, 0, [x * 21 - 8, x * 21 + 8], [y * 17 - 5.5, y * 17 + 5.5], 48, 54, BRIGHT);
    block(k, 0, [-13, 13], [-7, 7], 48, 57, STEEL); for (const x of [-8, 0, 8]) lathe(k, [[3.2, 0], [3.2, 1], [0, 1]], [x, 0, 57], [0, 0, 1], GOLD, false, 24);
    lathe(parts.crank, [[62, 40], [62, 43], [61, 44], [0, 44]], [0, 0, 0], [0, 0, 1], PLATE, false, 90);
    spot(parts.crank, WORKS.n, 0, WORKS.crank, (x, y) => lathe(parts.crank, [[4.6, 0], [4.6, 7], [3.8, 8], [1.8, 8], [1.6, 9.5], [0, 9.5]], [x, y, 44], [0, 0, 1], GOLD, false, 20));
    bar(parts.link, [0, 0, 48], [WORKS.link, 0, 48], 1.9, BRIGHT, 0); bar(parts.link, [WORKS.link - 9, 0, 48], [WORKS.link + 3, 0, 48], 2.9, BRIGHT);
    bar(parts.bolt, [WORKS.pin - 6, 0, WORKS.z], [WORKS.out, 0, WORKS.z], WORKS.r, BRIGHT, 1.6);
    return parts;
  }

  // The way out: the picture goes grain by grain, as the app's own light is made of grain, from the doorway outwards, and the grains that go catch
  // that light's green and gold. `d`: from the door's middle, in its squares; `cell`: which grain; `melt.x`: how far it has come, 0 to 1; `melt.y`: how far it has to go.
  const MELT = `
    vec4 melted(vec3 c, vec2 d, vec2 cell, float late) {
      if (melt.x <= 0.) return vec4(c, 1.);
      float keep = (length(d) + late - mix(-.7, melt.y + late, melt.x)) / .62, n = .72 * hash(cell) + .28 * grain(cell * .11), h = hash(cell + 71.);
      float a = smoothstep(n - .05, n + .05, clamp(keep, 0., 1.) * 1.1 - .05), near = smoothstep(1., .55, keep) * smoothstep(-.1, .3, keep);
      c += mix(vec3(.16, .46, .30), vec3(.92, .70, .30), step(.62, hash(cell + 13.))) * near * smoothstep(.55, 1., h) * .75;
      return vec4(c * a, a);
    }`;
  // ---------------------------------------------------------------- the light on them
  const LAMP = '0., 430., 270.'; // the lock's lamp: over the middle of the door, before the wall
  const VERTEX = `#version 300 es
    in vec3 at, no; in float metal; uniform mat4 place; uniform vec2 view; uniform float above; out vec3 world, way, own; flat out vec3 lamp; flat out float stuff;
    void main() {
      vec4 w = place * vec4(at, 1.); world = w.xyz; way = mat3(place) * no; own = at; stuff = metal;
      lamp = above > .5 ? transpose(mat3(place)) * (vec3(${LAMP}) - place[3].xyz) : vec3(0.); // where the lamp is, for the part itself
      float d = ${FAR}. - w.z; // the eye looks straight at the door's middle
      gl_Position = vec4(w.xy * ${FAR}. / view.x, (d - ${FAR}.) / 700. * d, d);
    }`;
  const FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 world, way, own; flat in vec3 lamp; flat in float stuff; out vec4 o;
    uniform vec2 arm[48]; uniform int corners; uniform float red, group, open, above; uniform mat3 aside; uniform float pull; uniform vec4 melt; // the last two of melt: the picture's width in dots, and in squares of the door; and one page's pixel is a grain
    uniform float dot1; // group: 2 the frame, 1 the door itself, -1 a rod, -2 the works on its other side; aside: how the part is turned; pull: how far the bars are drawn back
    float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
    float plate(vec2 p) {
      p.y = abs(p.y); float d = 1e9, s = 1.; // its lower half is its upper one's mirror image
      for (int i = 0, j = corners - 1; i < corners; j = i++) {
        vec2 e = arm[j] - arm[i], w = p - arm[i], b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(b, b));
        bvec3 c = bvec3(p.y >= arm[i].y, p.y < arm[j].y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s;
      }
      return s * sqrt(d);
    }
    float under(float d, float high) { return 1. - .62 * (1. - smoothstep(-.35 * high, .75 * high + 2., d)); } // what a thing so high above leaves of the light
    float gold(vec2 q, float h) { return under(abs(length(q) - ${V.WHEEL}.) - 3., h * .5) * under(length(q) - ${V.HUB}., h * .6) * mix(1., under(length(q) - 45., h), .25); } // the wheel's shadow; its arms turn, so theirs is a haze
    vec2 toward(vec2 p, float z) { return above > .5 ? clamp((lamp.xy - p) / max(lamp.z - z, 40.), -1.9, 1.9) : vec2(-.16, .42); }
    float shade(vec2 p, float z) { // the light falls from the upper left, or from the lamp: a shadow lies farther from it the higher its thing is
      vec2 l = toward(p, z); float s = 1., h;
      h = ${TURN}. - z; s *= gold(p + l * h, h);
      h = ${ROD}. - z; if (h > 0.) { vec2 q = p + l * h; q.y = abs(q.y); // the rods, two of them each other's mirror image, and the blocks they run in
        vec2 a = vec2(q.x + q.y, q.y - q.x) * .7071, b = vec2(-q.x, q.y); float to = ${V.REACH}. - pull;
        s *= under(min(length(a - vec2(clamp(a.x, 20., to), 0.)), length(b - vec2(clamp(b.x, 20., to), 0.))) - ${V.ROD / 2}, h * .7);
        q = p + l * 17.; q.y = abs(q.y); a = vec2(q.x + q.y, q.y - q.x) * .7071; b = vec2(-q.x, q.y);
        s *= under(min(min(box(a, vec2(136.5, 0.), vec2(8., 9.)), box(b, vec2(136.5, 0.), vec2(8., 9.))) + 60. * open * step(1.5, group), min(box(a, vec2(160., 0.), vec2(9., 13.)), box(b, vec2(160., 0.), vec2(9., 13.))) + 60. * open * step(group, 1.5)), 13.); }
      { vec2 q = p + l * 10.; q.y = abs(q.y); s *= under(box(q, vec2(0., 113.), vec2(10.5, 39.)), 12.); s *= under(box(q, vec2(${HINGE}., 128.), vec2(11., 40.)) + 60. * open, 12.); }
      if (z < ${ARM - 2}.) s *= under(plate(p + l * ${ARM - 3}.) + 60. * open * step(1.5, group), 15.);
      return s;
    }
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    ${MELT}
    float room(vec3 r) { // what the metal sees around it: a wide light above on the left, a strip on the left, a dark floor
      float up = dot(r, normalize(vec3(-.42, .72, .55)));
      return .30 + .50 * smoothstep(-.55, .95, up) + .62 * exp(-pow((dot(r, normalize(vec3(-.62, .28, .73))) - 1.) * 7., 2.)) + .20 * exp(-pow((r.x - .72) * 5., 2.)) * step(0., r.z);
    }
    void main() {
      vec3 n = normalize(way), v = normalize(vec3(0., 0., ${FAR}.) - world), glow = vec3(0.); int m = int(stuff + .5);
      if (m == ${ARMS} && aside[2].z > 0. && dot(way, vec3(0., 0., ${FAR}.) - world) < 0.) discard; // a side of the arm that faces away, seen edge-on, would show through as a line
      bool face = m == ${STEEL} && (group > 1.5 ? own.z > ${RIM - .5} : group > .5 && abs(own.z) < .5), wall = (m == ${STEEL} || m == ${LIP}) && abs(dot(aside[2], normalize(way))) < .5; float wide = length(own.xy), lit = 1.; // wall: turned, too, but seen from the side
      if (face) n = normalize(n + .16 * vec3(own.xy / ${V.DOOR}., 0.)); // a little domed, so the light runs over it
      if (group > .5 && m == ${ARMS}) n = normalize(n + .10 * vec3((own.xy - vec2(-80., 0.)) / 130., 0.));
      float k = room(reflect(-v, n)), edge = pow(1. - max(dot(n, v), 0.), 4.);
      vec3 c = m == ${GOLD} ? mix(vec3(.40, .24, .05), vec3(1.05, .80, .38), smoothstep(.28, 1.05, k)) + vec3(.55, .48, .30) * smoothstep(1.02, 1.5, k)
        : m == ${HOLE} ? vec3(.10, .09, .05) * (.6 + k)
        : mix(vec3(.24, .34, .28), vec3(.92, .965, .93), smoothstep(.22, m == ${STEEL} || m == ${ARMS} ? .96 : 1.12, k));
      c += edge * .12;
      if (face) lit = shade(own.xy, max(own.z, 0.));
      else if (m == ${LIP}) { // the gap between the frame and the door: the one thing that lights red
        c = mix(vec3(.16, .12, .07), vec3(.62, .47, .26), smoothstep(.2, 1.1, k)) * mix(.45, 1., smoothstep(-16., 0., own.z));
        c = mix(c, vec3(.06, .01, .02), red); glow = vec3(.86, .22, .30) * red * (1. - open);
      } else if (group > .5 && m == ${ARMS} && way.z > -.2) lit = shade(own.xy, own.z);
      if (group < -1.5 && own.z < 46.) { // the works lie deep: their rings and bolts shade what is under them
        vec2 q = own.xy + toward(own.xy, own.z) * (${WORKS.z}. - own.z) * .6; float w = length(q), a = fract(atan(q.y, q.x) / 6.28319 * ${WORKS.n}.); a = min(a, 1. - a) / ${WORKS.n}. * 6.28319;
        if (own.z < 21.) lit = under(max(w * sin(a) - ${WORKS.r}., 80. - w), 9.) * .8;
        w = length(own.xy + toward(own.xy, own.z) * (50. - own.z)); lit *= under(abs(w - 97.5) - 5.5, 9.) * under(119. - 7. - w, 16.) * under(w - 62., 10.);
      }
      c *= mix(vec3(.10, .20, .15), vec3(1.), lit);
      if (above > .5) { // the lock's one lamp, over the door and a little before it: only what faces it is lit, and all else is nearly night
        // what each part is made of, in its surface: how it leans here (n), which way it was worked (along), how clean it is (gloss)
        vec3 along = vec3(0.); float gloss = 1., drawn = 0.;
        vec2 out2 = own.xy / max(wide, 1.);
        if (face) { // turned on a lathe: fine rings, and the lamp fans out across them
          float a = atan(own.y, own.x), rings = .6 * grain(vec2(wide * 1.5, a * 5.)) + .4 * grain(vec2(wide * .55 + 40., a * 2.));
          n = normalize(n + aside * vec3(out2 * (rings - .5) * .34, 0.));
          along = aside * vec3(-out2.y, out2.x, 0.); gloss = .62 + .76 * rings; drawn = 1.;
        } else if (m == ${ARMS}) { // the door's steel, brushed straight up and down
          float marks = .5 * grain(vec2(own.x * 1.9, own.y * .035)) + .3 * grain(vec2(own.x * .7 + 20., own.y * .02)) + .2 * grain(vec2(own.x * 3.4 + 50., own.y * .08));
          n = normalize(n + aside * vec3((marks - .5) * .30, 0., 0.)); along = aside * vec3(1., 0., 0.); gloss = .66 + .68 * marks; drawn = .8;
        } else if (m == ${BRIGHT} || m == ${STEEL} || m == ${PLATE}) { // machined: marks around each bar
          float at2 = wall ? own.z * 1.4 : group < -.5 && m == ${BRIGHT} ? wide : group < -1.5 ? wide : own.y, marks = .75 * grain(vec2(at2 * 2.1, 3.)) + .25 * grain(vec2(at2 * .5, 11.));
          if (m == ${PLATE}) marks = mix(.5, grain(own.xy * vec2(.5, 2.4)), .35); // the small blocks are ground smooth
          n = normalize(n + aside * (wall ? vec3(0., 0., 1.) : vec3(group < -.5 ? out2 : vec2(0., 1.), 0.)) * (marks - .5) * .22); gloss = .72 + .56 * marks;
        } else if (m == ${GOLD}) { // polished, and handled; its flat hub is turned, like the door
          gloss = .62 + .62 * grain(own.xy * .11 + 5.) + .12 * grain(own.xy * 1.1);
          if (wide < ${V.HUB}. && abs(way.z) > .9 * length(way)) { float rings = grain(vec2(wide * 2.6, atan(own.y, own.x) * 2.)); n = normalize(n + aside * vec3(out2 * (rings - .5) * .22, 0.)); along = aside * vec3(-out2.y, out2.x, 0.); gloss *= .7 + .6 * rings; drawn = .7; }
        }
        vec3 to = vec3(${LAMP}) - world, l = normalize(to), h = normalize(l + v);
        vec3 base = m == ${GOLD} ? vec3(.95, .64, .22) : m == ${HOLE} ? vec3(.05) : m == ${LIP} ? vec3(.70, .50, .26) * mix(.25, .9, smoothstep(-18., 0., own.z)) : vec3(.80, .88, .83);
        if (m == ${BRIGHT} || m == ${PLATE}) { vec2 q = own.xy + toward(own.xy, own.z) * (${TURN}. - own.z); lit = gold(q, ${TURN}. - own.z); } // the wheel's shadow on the bars under it
        float across = world.x / (150. + .30 * (200. - world.y)), falls = 150000. / dot(to, to) * exp(-across * across * .8); // wider and fainter as it falls
        float dark = lit * lit, faces = max(dot(n, l), 0.), shine = max(dot(n, h), 0.), brushed = max(dot(n, normalize(h * vec3(1., .3, 1.))), 0.), fan = sqrt(max(1. - pow(dot(along, h), 2.), 0.)); // turned metal draws the lamp out into a line across its marks
        vec3 gleam = m == ${GOLD} ? vec3(1., .80, .42) : vec3(.92, 1., .95);
        c = base * (vec3(.030, .052, .043) + faces * falls * dark * 1.5 * mix(.5, 1., max(n.z, n.y)) * vec3(1., 1.02, .95)) + c * .05
          + gleam * falls * dark * step(.001, faces) * (.42 * pow(shine, 14.) + 1.3 * pow(shine, 80.) + (m == ${BRIGHT} || m == ${GOLD} ? .62 * pow(brushed, 40.) : 0.) + drawn * (.46 * pow(fan, 26.) + .34 * pow(fan, 160.))) * gloss * (m == ${HOLE} ? 0. : face || m == ${ARMS} ? .8 : 1.)
          + vec3(.10, .16, .13) * edge * (.35 + .65 * smoothstep(-.4, 1., n.y));
        if (m == ${GOLD}) { // polished: it mirrors the lamp's light on the wall above it, and the dark everywhere else
          vec3 back = reflect(-v, n);
          c = c * mix(.62, 1., smoothstep(-.35, .55, back.y)) + vec3(1., .80, .42) * falls * dark * gloss * (.55 * smoothstep(.62, .80, back.y) * (1. - smoothstep(.93, 1., back.y)) + .10 * smoothstep(.45, .9, -back.y));
        }
        c = c / (1. + .32 * c);
        if (group > 1.5 && m != ${LIP}) c *= mix(.16, 1., smoothstep(-84., -10., own.z)); // the way in gets darker
        if (m == ${LIP}) c = mix(c, vec3(.06, .01, .02), red);
      }
      o = melted(c + glow, (gl_FragCoord.xy / melt.z - .5) * melt.w, floor(gl_FragCoord.xy / dot1), .75);
      if (o.a < .004) discard;
    }`;

  const turnZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
  const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + i % 4] * b[(i >> 2) * 4 + k], 0));
  const swung = (t) => { const c = Math.cos(t), s = Math.sin(t); return times(times(shift(HINGE, 0, AXIS), [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]), shift(-HINGE, 0, -AXIS)); };

  /** Draws the door on `canvas`, a square `across` units wide; null where the phone can't. `show` takes the wheel's turn and the door's swing (radians),
   *  how far the rods are drawn back (units), how red its groove is and how far it has gone in grain (0 to 1).
   *  `above`: how much only a lamp over it lights it (0 to 1), as on the lock. */
  function make(canvas, across, above = 0) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
    ['at', 'no', 'metal'].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const at = (n) => gl.getUniformLocation(prog, n), u = Object.fromEntries(['place', 'view', 'red', 'group', 'open', 'above', 'aside', 'pull', 'corners', 'arm', 'melt', 'dot1'].map((n) => [n, at(n)]));
    const s = solids(), all = [], runs = {};
    const add = (name, list) => { runs[name] = [all.length / 7, list.length / 7]; for (const x of list) all.push(x); };
    add('frame', s.frame); add('hinges', s.hinges); add('door', s.door); for (const n of ['bolt', 'link', 'crank', 'back']) add(n, s[n]); add('wheel', s.wheel); s.rods.forEach((r, i) => add('rod' + i, r));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [1, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from); });
    const p = about(V.HALF);
    gl.uniform1f(u.above, above); gl.uniform1i(u.corners, p.length); gl.uniform2fv(u.arm, new Float32Array(p.flat()));
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
    let now = { turn: 0, swing: 0, back: 0, red: 0, melt: 0, reach: 3 };
    const about2 = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]; // the other side faces the other way
    /** The bolts, once the door is off its frame, and what moves them, if the eye can see behind the door. */
    function works(door, back) {
      const side = times(door, about2), r = WORKS.pin - back * WORKS.pull, { crank, link, n } = WORKS, seen = side[8] * -side[12] + side[9] * -side[13] + side[10] * (FAR - side[14]) > 0;
      const lean = Math.acos((crank * crank + r * r - link * link) / (2 * crank * r)); // the links are stiff: as the plate turns they pull the bolts in
      if (seen) { draw('back', side, -2); draw('crank', times(side, turnZ(-lean)), -2); }
      for (let i = 0; i < n; i++) {
        const a = turnZ(i / n * TAU);
        draw('bolt', times(times(side, a), shift(r - WORKS.pin, 0, 0)), -1);
        if (seen) { const x = crank * Math.cos(lean), y = -crank * Math.sin(lean); draw('link', times(times(side, a), times(shift(x, y, 0), turnZ(Math.atan2(-y, r - x)))), -1); }
      }
    }
    function draw(name, place, group) { gl.uniformMatrix4fv(u.place, false, place); gl.uniformMatrix3fv(u.aside, false, [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => place[i])); gl.uniform1f(u.group, group); gl.drawArrays(gl.TRIANGLES, ...runs[name]); }
    function show(next) {
      now = { ...now, ...next };
      const w = Math.round(canvas.clientWidth * Math.min(root.devicePixelRatio || 1, 3));
      if (!w || gl.isContextLost()) return;
      if (canvas.width !== w) canvas.width = canvas.height = w;
      gl.viewport(0, 0, w, w); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.view, across / 2, across / 2); gl.uniform1f(u.red, now.red); gl.uniform1f(u.open, Math.min(1, Math.abs(now.swing) * 4)); gl.uniform1f(u.pull, now.back);
      gl.uniform4f(u.melt, now.melt, now.reach, w, across / SQUARE); gl.uniform1f(u.dot1, w / canvas.clientWidth);
      const door = swung(now.swing);
      draw('frame', shift(0, 0, 0), 2);
      draw('hinges', shift(0, 0, 0), 0);
      draw('door', door, 1);
      if (now.swing) works(door, now.back);
      V.RODS.forEach((t, i) => { const a = -t * Math.PI / 180; draw('rod' + i, times(door, shift(-now.back * Math.cos(a), -now.back * Math.sin(a), 0)), -1); });
      draw('wheel', times(door, turnZ(now.turn)), 0);
    }
    return { show };
  }
  // ---------------------------------------------------------------- the room it stands in
  const FLOOR = .406; // where the wall meets the floor, just under the door: in the door's squares, from its middle down
  const ROOM = `#version 300 es
    precision highp float;
    uniform vec2 size, door; uniform float side, dot1; out vec4 o; // the door's middle and its square, and one of the page's pixels, in the picture's
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float bell(float x) { return exp(-x * x); }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), p = (at - door) / side; // from the door's middle, down
      float px = dot1 / side, top = -door.y / side, fall = p.y - top;
      vec3 lamp = vec3(.80, .90, .79), c;
      // the lamp is let into the ceiling: its light falls as a cone, wider and fainter, with a brighter heart
      float wide = .060 + .42 * fall, beam = (.55 * bell(p.x / wide) + .45 * bell(p.x / (wide * .55))) * exp(-fall * 2.1) * .78 + bell(p.x / (.085 + .5 * fall)) * exp(-fall * 15.) * .75;
      beam *= .92 + .16 * grain(vec2(p.x * 3. / (fall + .3), fall * 1.6)); // the air isn't quite even
      if (p.y < ${FLOOR}) {
        float lit = .030 + .16 * exp(-fall * 1.5) * bell(p.x / .62) + .05 * bell(length(p - vec2(0., -.1)) / .7), rough = .9 + .2 * grain(at / dot1 * .9) * grain(at / dot1 * .06);
        c = vec3(.34, .50, .41) * lit * rough;
        for (int i = 0; i < 2; i++) { // the joints of its panels: a dark line, and an edge that catches the light
          float x = p.x - (i == 0 ? -.62 : .62);
          c *= 1. - .75 * bell(x / (px * .8)); c += lamp * (.012 + .10 * lit) * bell((x - (i == 0 ? 1. : -1.) * px * 1.5) / (px * .6));
        }
        float ceiling = p.y - top - 11. * px;
        if (ceiling < 0.) c *= .45;
        c += lamp * .10 * bell(ceiling / (px * .7)) * bell(p.x / .5);
        c *= 1. - .55 * exp(-(${FLOOR} - p.y) * 26.); // darker where it meets the floor
        c += lamp * beam;
        vec2 cell = floor(p * 15.), mote = vec2(hash(cell + 3.), hash(cell + 41.)) * .8 + .1; // a little dust in the beam
        float speck = step(.86, hash(cell + 90.)) * (.25 + .75 * hash(cell + 17.));
        c += lamp * speck * smoothstep(.95, .1, length(fract(p * 15.) - mote) / 15. / px) * min(1., beam * 5.) * .55 * smoothstep(.06, .2, fall);
      } else {
        float down = p.y - ${FLOOR}, far = .10 / (down + .035); // dark polished stone, seen low: its marks lie long and flat, closer together far off
        vec2 q = vec2(p.x * (2.2 + far * 1.6), far * 5.);
        float cloud = .6 * grain(q * vec2(1.6, 1.4)) + .4 * grain(q * vec2(4.3, 3.1) + 9.), fine = grain(vec2(p.x * 26., far * 34.) + 31.); // its clouds, and the wear on it
        float scratch = pow(grain(vec2(p.x * 5. + down * 9., down * 210.)), 7.) * .9, polish = .30 + .95 * smoothstep(.2, .85, cloud) * (.80 + .4 * fine) + scratch;
        float x = p.x + (cloud - .5) * .045; // what stands above it, drawn down and blurred by the stone
        float seen = bell(x / (.052 + .34 * down)) + .34 * bell(x / (.20 + .3 * down)) + .50 * bell((x + .371) / (.036 + .20 * down)) + .16 * bell((x - .26) / .12);
        c = vec3(.020, .028, .023) * (.5 + cloud) * exp(-down * 5.) + vec3(.80, .79, .62) * seen * polish * (exp(-down * 9.) * .75 + bell((down - .035) / .045) * bell(p.x / .16) * .55) * smoothstep(-.010, .022, down);
        c += vec3(.62, .68, .56) * bell((down - px * .7) / (px * .7)) * (.07 + .30 * bell(p.x / .30)); // the edge of it
        c *= bell(p.x / .80);
      }
      c = mix(vec3(.0078, .0196, .0118), c, bell(p.x / 1.5)) * mix(1., .0, smoothstep(.62, .80, p.y)) + vec3(.0078, .0196, .0118) * smoothstep(.55, .80, p.y);
      if (length(p) < .35) { o = vec4(0.); return; } // the doorway: the app is behind it
      o = vec4(c + (hash(at) + hash(at + 57.) - 1.) / 255., 1.); // so that the dark has no rings
    }`;
  const SHOWN = `#version 300 es
    precision highp float;
    uniform sampler2D drawn; uniform vec2 size, door, melt; uniform float side, dot1; out vec4 o;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    ${MELT}
    void main() {
      vec4 c = texelFetch(drawn, ivec2(gl_FragCoord.xy), 0); vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
      o = melted(c.rgb, (at - door) / side, floor(at / dot1), 0.) * c.a;
    }`;
  /** The room, on `canvas`: worked out once for its size, then only shown. Null where the phone can't.
   *  `fit` takes the door's square and its middle in the page's pixels; `show` how far the room has gone in grain (0 to 1). */
  function room(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
    if (!gl) return null;
    const program = (text) => {
      const prog = gl.createProgram();
      for (const [type, t] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, text]]) { const s = gl.createShader(type); gl.shaderSource(s, t); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
      gl.linkProgram(prog);
      return gl.getProgramParameter(prog, gl.LINK_STATUS) ? { prog, at: (n) => gl.getUniformLocation(prog, n) } : null;
    };
    const drawn = program(ROOM), shown = drawn && program(SHOWN);
    if (!shown) return null;
    const picture = gl.createTexture(), frame = gl.createFramebuffer(), melt = shown.at('melt');
    let reach = 3, ready = false;
    gl.bindTexture(gl.TEXTURE_2D, picture);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST);
    function show(gone) {
      if (!ready || gl.isContextLost()) return;
      gl.uniform2f(melt, gone, reach);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { show, get reach() { return reach; },
      fit({ side, mid, at }) {
        const px = Math.min(root.devicePixelRatio || 1, 3), W = canvas.clientWidth, H = canvas.clientHeight, w = Math.round(W * px), h = Math.round(H * px);
        if (!w || !h || gl.isContextLost()) return;
        reach = Math.hypot(Math.max(mid, W - mid), Math.max(at, H - at)) / side; // its farthest corner
        canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
        for (const { prog, at: u } of [drawn, shown]) { gl.useProgram(prog); gl.uniform2f(u('size'), w, h); gl.uniform2f(u('door'), mid * px, at * px); gl.uniform1f(u('side'), side * px); gl.uniform1f(u('dot1'), px); }
        gl.useProgram(drawn.prog); gl.bindTexture(gl.TEXTURE_2D, null); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, picture); gl.useProgram(shown.prog);
        ready = true;
        show(0);
      } };
  }
  root.Door = { make, room };
})(window);
