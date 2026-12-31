/*
 * The vault's door in three dimensions, for the lock (js/lock.js): the icon's door (js/vault.js), whose every part is a solid: a frame in
 * the wall lined with bronze, a thick door with a stepped plug, a heavy arm on hinges, rods that run through blocks on the door into catches on the frame, and a wheel. Steel and
 * gold reflect one light from the upper left, and each part throws its shadow on what is under it. Drawn with WebGL 2, only when
 * something changes. Under the lock's lamp each part shows what it is made of: a door turned on a lathe, its arm of
 * the same steel brushed straight, machined bars and a polished brass wheel, all under one film grain. Its units are the icon's, from the door's middle: x right, y up, z toward you.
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
    plate(d, about(V.YOKED), FACE, ARM, ARMS, 2.4);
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

  // ---------------------------------------------------------------- the light on them
  const LAMP = '0., 430., 270.'; // the lock's lamp: over the middle of the door, before the wall
  const VERTEX = `#version 300 es
    in vec3 at, no; in float metal; uniform mat4 place; uniform vec2 view; uniform float above, eye; out vec3 world, way, own; flat out vec3 lamp; flat out float stuff;
    void main() {
      vec4 w = place * vec4(at, 1.); world = w.xyz; way = mat3(place) * no; own = at; stuff = metal;
      lamp = above > .5 ? transpose(mat3(place)) * (vec3(${LAMP}) - place[3].xyz) : vec3(0.); // where the lamp is, for the part itself
      float d = eye - w.z; // the eye looks straight at the door's middle, and may go in
      gl_Position = vec4(w.xy * ${FAR}. / view.x, -w.z / 700. * d, d);
    }`;
  // The lock's grain, the silk's (js/light.js) over what is drawn: a little more light far oftener than less, and specks of the next colour,
  // green in the dark and gold where it is bright. Its size is the page's, whatever the screen's dots; it holds still on the screen.
  // Its noise and the way it is mixed are from Paper Shaders 0.0.84's grain-gradient, Copyright 2026 Paper, Apache License 2.0 (vendor/paper/LICENSE); changed here.
  const GRAIN = `vec3 permute(vec3 x) { return mod(((x * 34.) + 1.) * x, 289.); }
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
    vec3 film(vec3 c, float base, float edge, float much) {
      float speck = max(base - .38, 0.), light = clamp(dot(c, vec3(.3, .55, .15)) * 1.5, 0., 1.);
      edge *= edge < 0. ? .45 : 1.;
      vec3 next = mix(vec3(.09, .36, .27), vec3(1., .78, .40), smoothstep(.12, .60, light));
      return max(c * (1. + .95 * much * edge) + next * (1.2 * much * speck * (.03 + .9 * light * (1. - .5 * light)) + .085 * max(edge, 0.)), 0.);
    }
    vec3 film(vec3 c, vec2 p, float much) { float base = snoise(p * .975); return film(c, base, base * (.45 + .55 * snoise(p * .3375)), much); } // p: in the page's pixels`;
  const FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 world, way, own; flat in vec3 lamp; flat in float stuff; out vec4 o;
    uniform vec2 arm[48]; uniform int corners; uniform float red, green, group, open, above, dot1; uniform vec4 folds; uniform mat3 aside; uniform float pull; uniform float eye; // group: 2 the frame, 1 the door itself, -1 a rod, -2 the works on its other side; aside: how the part is turned; pull: how far the bars are drawn back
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
    ${GRAIN}
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float room(vec3 r) { // what the metal sees around it: a wide light above on the left, a strip on the left, a dark floor
      float up = dot(r, normalize(vec3(-.42, .72, .55)));
      return .30 + .50 * smoothstep(-.55, .95, up) + .62 * exp(-pow((dot(r, normalize(vec3(-.62, .28, .73))) - 1.) * 7., 2.)) + .20 * exp(-pow((r.x - .72) * 5., 2.)) * step(0., r.z);
    }
    void main() {
      vec3 n = normalize(way), v = normalize(vec3(0., 0., eye) - world), glow = vec3(0.); int m = int(stuff + .5);
      if (m == ${ARMS} && aside[2].z > 0. && dot(way, vec3(0., 0., eye) - world) < 0.) discard; // a side of the arm that faces away, seen edge-on, would show through as a line
      bool face = m == ${STEEL} && (group > 1.5 ? own.z > ${RIM - .5} : group > .5 && abs(own.z) < .5), wall = (m == ${STEEL} || m == ${LIP}) && abs(dot(aside[2], normalize(way))) < .5; float wide = length(own.xy), lit = 1.; // wall: turned, too, but seen from the side
      if (face) n = normalize(n + .16 * vec3(own.xy / ${V.DOOR}., 0.)); // a little domed, so the light runs over it
      if (group > .5 && m == ${ARMS}) n = normalize(n + .10 * vec3((own.xy - vec2(-80., 0.)) / 130., 0.));
      float k = room(reflect(-v, n)), edge = pow(1. - max(dot(n, v), 0.), 4.);
      vec3 c = m == ${GOLD} ? mix(vec3(.40, .24, .05), vec3(1.05, .80, .38), smoothstep(.28, 1.05, k)) + vec3(.55, .48, .30) * smoothstep(1.02, 1.5, k)
        : m == ${HOLE} ? vec3(.10, .09, .05) * (.6 + k)
        : mix(vec3(.23, .34, .31), vec3(.92, .965, .95), smoothstep(.22, m == ${STEEL} || m == ${ARMS} ? .96 : 1.12, k));
      c += edge * .12;
      if (face) lit = shade(own.xy, max(own.z, 0.));
      else if (m == ${LIP}) { // the gap between the frame and the door: the one thing that lights, red or green
        c = mix(vec3(.16, .12, .07), vec3(.62, .47, .26), smoothstep(.2, 1.1, k)) * mix(.45, 1., smoothstep(-16., 0., own.z));
        c = mix(c, vec3(.06, .01, .02), red); c = mix(c, vec3(.01, .05, .03), green); glow = vec3(.86, .22, .30) * red * (1. - open) + vec3(.24, .82, .50) * green; // green stays on as the door opens
      } else if (group > .5 && m == ${ARMS} && way.z > -.2) lit = shade(own.xy, own.z);
      if (group < -1.5 && own.z < 46.) { // the works lie deep: their rings and bolts shade what is under them
        vec2 q = own.xy + toward(own.xy, own.z) * (${WORKS.z}. - own.z) * .6; float w = length(q), a = fract(atan(q.y, q.x) / 6.28319 * ${WORKS.n}.); a = min(a, 1. - a) / ${WORKS.n}. * 6.28319;
        if (own.z < 21.) lit = under(max(w * sin(a) - ${WORKS.r}., 80. - w), 9.) * .8;
        w = length(own.xy + toward(own.xy, own.z) * (50. - own.z)); lit *= under(abs(w - 97.5) - 5.5, 9.) * under(119. - 7. - w, 16.) * under(w - 62., 10.);
      }
      c *= mix(vec3(.08, .20, .17), vec3(1.), lit);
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
        vec3 base = m == ${GOLD} ? vec3(.84, .53, .19) : m == ${HOLE} ? vec3(.05) : m == ${LIP} ? vec3(.50, .34, .17) * mix(.25, .9, smoothstep(-18., 0., own.z)) : m == ${ARMS} || face ? vec3(.42, .515, .45) : vec3(.50, .575, .49);
        if (m == ${BRIGHT} || m == ${PLATE}) { vec2 q = own.xy + toward(own.xy, own.z) * (${TURN}. - own.z); lit = gold(q, ${TURN}. - own.z); } // the wheel's shadow on the bars under it
        float across = world.x / (150. + .30 * (200. - world.y)), falls = 150000. / dot(to, to) * exp(-across * across * .8); // wider and fainter as it falls
        float dark = lit * lit, faces = max(dot(n, l), 0.), shine = max(dot(n, h), 0.), brushed = max(dot(n, normalize(h * vec3(1., .3, 1.))), 0.), fan = sqrt(max(1. - pow(dot(along, h), 2.), 0.)); // turned metal draws the lamp out into a line across its marks
        vec3 gleam = m == ${GOLD} ? vec3(.95, .74, .38) : m == ${ARMS} || face ? vec3(.60, .68, .57) : vec3(1.55, 1.64, 1.42);
        c = base * (vec3(.050, .084, .070) + faces * falls * dark * 1.5 * mix(.5, 1., max(n.z, n.y)) * vec3(1., 1.02, .95)) + c * .05
          + gleam * falls * dark * step(.001, faces) * (.42 * pow(shine, 14.) + 1.3 * pow(shine, 80.) + (m == ${BRIGHT} || m == ${GOLD} ? .62 * pow(brushed, 40.) : 0.) + drawn * (.46 * pow(fan, 26.) + .34 * pow(fan, 160.))) * gloss * (m == ${HOLE} ? 0. : face || m == ${ARMS} ? .8 : 1.)
          + vec3(.16, .22, .18) * edge * (.35 + .65 * smoothstep(-.4, 1., n.y));
        // The folds of light on the wall reach the metal from its two sides, most where they come near it, and each eased edge catches what comes from its side
        float lean = abs(dot(aside[2], normalize(way))), eased = m == ${LIP} || m == ${HOLE} ? 0. : smoothstep(.35, .62, lean) * (1. - smoothstep(.80, .95, lean)), round2 = m == ${BRIGHT} ? 1. : 0.;
        vec3 left = vec3(-262., folds.x, 70.) - world, right = vec3(262., folds.y, 70.) - world;
        float a = folds.z / (1. + dot(left, left) / 26000.), b = folds.w / (1. + dot(right, right) / 26000.); left = normalize(left); right = normalize(right);
        vec3 gold2 = vec3(.98, .86, .58), pale = vec3(.72, .92, .74), own2 = m == ${GOLD} ? vec3(1., .74, .36) : vec3(1.);
        c += base * (gold2 * a * max(dot(n, left), 0.) + pale * b * max(dot(n, right), 0.)) * .22 * mix(.6, 1., lit);
        c += own2 * (gold2 * a * pow(max(dot(n, normalize(left + v)), 0.), 22.) + pale * b * pow(max(dot(n, normalize(right + v)), 0.), 22.)) * (.06 + 1.05 * round2);
        vec2 out3 = normalize(n.xy + 1e-4);
        c += own2 * eased * (.35 + .65 * lit) * (vec3(.86, .97, .82) * (.13 + .85 * falls * pow(max(out3.y, 0.), 1.5)) + gold2 * a * 1.15 * pow(max(dot(out3, normalize(left.xy)), 0.), 1.5) + pale * b * .95 * pow(max(dot(out3, normalize(right.xy)), 0.), 1.5));
        if (m == ${GOLD}) { // polished: it mirrors the lamp's light on the wall above it, and the dark everywhere else
          vec3 back = reflect(-v, n);
          c = c * mix(.62, 1., smoothstep(-.35, .55, back.y)) + vec3(1., .80, .42) * falls * dark * gloss * (.55 * smoothstep(.62, .80, back.y) * (1. - smoothstep(.93, 1., back.y)) + .10 * smoothstep(.45, .9, -back.y));
        }
        c = c / (1. + .32 * c);
        if (group > 1.5 && m != ${LIP}) c *= mix(.16, 1., smoothstep(-84., -10., own.z)); // the way in gets darker
        if (m == ${LIP}) c = mix(mix(c, vec3(.06, .01, .02), red), vec3(.01, .05, .03), green);
      }
      c += glow; o = vec4(above > .5 ? film(c, gl_FragCoord.xy / dot1, .5) : c, 1.); // half as much on the steel, whose own marks stay
    }`;

  const turnZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
  const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + i % 4] * b[(i >> 2) * 4 + k], 0));
  const swung = (t) => { const c = Math.cos(t), s = Math.sin(t); return times(times(shift(HINGE, 0, AXIS), [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]), shift(-HINGE, 0, -AXIS)); };

  /** Draws the door on `canvas`, a square `across` units wide; null where the phone can't. `show` takes the wheel's turn and the door's swing (radians),
   *  how far the rods are drawn back (units), and how red or green the light in its groove is (0 to 1).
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
    const at = (n) => gl.getUniformLocation(prog, n), u = Object.fromEntries(['place', 'view', 'red', 'green', 'group', 'open', 'above', 'aside', 'pull', 'corners', 'arm', 'eye', 'dot1', 'folds'].map((n) => [n, at(n)]));
    const s = solids(), all = [], runs = {};
    const add = (name, list) => { runs[name] = [all.length / 7, list.length / 7]; for (const x of list) all.push(x); };
    add('frame', s.frame); add('hinges', s.hinges); add('door', s.door); for (const n of ['bolt', 'link', 'crank', 'back']) add(n, s[n]); add('wheel', s.wheel); s.rods.forEach((r, i) => add('rod' + i, r));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [1, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from); });
    const p = about(V.HALF);
    gl.uniform1f(u.above, above); gl.uniform1i(u.corners, p.length); gl.uniform2fv(u.arm, new Float32Array(p.flat()));
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
    let now = { turn: 0, swing: 0, back: 0, red: 0, green: 0, folds: [0, 0, 0, 0] };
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
      if (canvas.width !== w || canvas.height !== w) { canvas.width = w; canvas.height = w; }
      gl.viewport(0, 0, w, w); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.view, across / 2, across / 2); gl.uniform1f(u.dot1, Math.min(root.devicePixelRatio || 1, 3)); gl.uniform4fv(u.folds, now.folds); gl.uniform1f(u.red, now.red); gl.uniform1f(u.green, now.green); gl.uniform1f(u.open, Math.min(1, Math.abs(now.swing) * 4)); gl.uniform1f(u.pull, now.back); gl.uniform1f(u.eye, FAR);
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
  // The silk on the wall is the page's own (js/light.js), its folds larger and fewer, and dark behind the vault; in units of 879 across, the door's middle at 448, 518.
  /** How light the silk is at a place and a moment (seconds), before the vault's dark: the shader's `cloth`, for the few places the door asks about. */
  function cloth(x, y, t) {
    const part = (v) => v - Math.floor(v), hash = (a, b, c) => { let p = [part(a * .1031), part(b * .1031), part(c * .1031)]; const d = p[0] * (p[2] + 31.32) + p[1] * (p[1] + 31.32) + p[2] * (p[0] + 31.32); p = p.map((v) => v + d); return part((p[0] + p[1]) * p[2]); };
    const qx = x * .365, qy = y * .365 + 34, rx = qx * .921 + qy * .389, ry = qy * .921 - qx * .389, first = Math.floor(ry / 118);
    let v = 0;
    for (let i = first - 1; i < first + 4; i++) {
      const h = hash(i + 20, 3, 7), g = hash(i + 20, 9, 2), a = rx * (.0085 + .003 * h) + 6.28 * g + t * (.29 + .14 * h), b = rx * .0047 + 2.6 * i - t * .24, lean = 20 * (.0085 * Math.cos(a) + .0037 * Math.cos(b));
      const d = (ry - (i + .35 * (h - .5)) * 118 - 20 * (Math.sin(a) + .8 * Math.sin(b))) / Math.sqrt(1 + lean * lean), on = .42 + .58 * (.5 + .5 * Math.sin(rx * .0105 + 4 * g + 1.9 * i + t * .31));
      v = Math.max(v, (.5 + .16 * g) * on * Math.exp(-Math.pow(Math.abs(d) / (d > 0 ? 30 * (.8 + .5 * h) : 62 * (.8 + .5 * g)), d > 0 ? 1.7 : 1.4)));
    }
    return v;
  }
  /** What of the silk's light reaches the door from its left and from its right at a moment: how high each comes from (the door's units, up), then how strong each is. */
  function folds(t) {
    const side = (x) => {
      let all = 0, high = 0;
      for (let y = 230; y <= 730; y += 50) { const v = Math.pow(cloth(x, y, t) / .6, 2); all += v; high += v * (518 - y) / 1.245; }
      return [high / (all + .2), Math.min(1.25, all / 3.2)];
    };
    const [a, b] = [side(110), side(800)];
    return [a[0], b[0], a[1], b[1]];
  }
  const START = `#version 300 es
    precision highp float;
  `;
  const NOISE = START + `
    uniform vec2 size; uniform float dot1; out vec4 o;
    ${GRAIN}
    void main() { vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dot1; float base = snoise(p * .975); o = vec4(vec2(base, base * (.45 + .55 * snoise(p * .3375))) * .5 + .5, 0., 1.); }`; // the grain holds still: worked out once
  const ROOM = START + `
    uniform vec2 size, door; uniform float side, dot1, t; uniform sampler2D noise; out vec4 o; // the door's middle and its square, and one of the page's pixels, in the picture's
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    ${GRAIN}
    float bell(float x) { return exp(-x * x); }
    vec3 silk(float v) { // from the dark to the light: deep green, pale green, and at its brightest soft gold
      const vec3 C[8] = vec3[8](vec3(.010, .040, .035), vec3(.040, .115, .097), vec3(.110, .275, .228), vec3(.240, .415, .330), vec3(.375, .550, .440), vec3(.515, .680, .540), vec3(.720, .780, .620), vec3(.870, .840, .670));
      float at = clamp(v, 0., 1.) * 7.; int n = min(int(at), 6); return mix(C[n], C[n + 1], smoothstep(0., 1., at - float(n)) * .4 + (at - float(n)) * .6);
    }
    float hash3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float cloth(vec2 at) { // long folds falling side by side, each with its own sway, width and light
      vec2 q = at * .365 + vec2(0., 34.), r = vec2(q.x * .921 + q.y * .389, q.y * .921 - q.x * .389); // x along the folds, y across them
      float v = 0., first = floor(r.y / 118.);
      for (int n = -1; n < 4; n++) { // the ones near enough to be seen here
        float i = first + float(n), h = hash3(vec3(i + 20., 3., 7.)), g = hash3(vec3(i + 20., 9., 2.));
        float a = r.x * (.0085 + .003 * h) + 6.28 * g + t * (.29 + .14 * h), b = r.x * .0047 + 2.6 * i - t * .24, lean = 20. * (.0085 * cos(a) + .0037 * cos(b));
        float d = (r.y - (i + .35 * (h - .5)) * 118. - 20. * (sin(a) + .8 * sin(b))) / sqrt(1. + lean * lean), on = .42 + .58 * (.5 + .5 * sin(r.x * .0105 + 4. * g + 1.9 * i + t * .31));
        v = max(v, (.5 + .16 * g) * on * exp(-pow(abs(d) / (d > 0. ? 30. * (.8 + .5 * h) : 62. * (.8 + .5 * g)), d > 0. ? 1.7 : 1.4)));
      }
      return v;
    }
    /** The silk as a projector throws it on the wall: how light, and how much of that is gold. */
    vec2 thrown(float x, float y) {
      float v = cloth(vec2(x, y)), dark = 1. - .72 * exp(-pow(length(vec2(x - 448., (y - 500.) * .95)) / 300., 4.)); // darker behind the vault
      return vec2(1.06 * pow(v / .60, 2.), smoothstep(.42, .60, v)) * dark;
    }
    void main() {
      vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), p = (at - door) / side; // from the door's middle, down
      if (length(p) < .35) { o = vec4(0.); return; } // the doorway: the app is behind it
      float sill = door.y + ${FLOOR} * side;
      // the light's own units: 879 across; 743 down to the floor, at the door's scale, and 1047 more to the foot of the screen
      float x = at.x / size.x * 879., y = at.y < sill ? 743. + (p.y - ${FLOOR}) * 523. : 743. + (at.y - sill) / (size.y - sill) * 1047., top = 743. - (${FLOOR} + door.y / side) * 523., down = y - 743., light = .015, warm = 0.;
      if (down < 0.) {
        float fall = y - top; // the lamp above the door
        light += .48 * bell((x - 448.) / (48. + .10 * fall)) * exp(-fall / 105.) + .24 * bell((x - 448.) / (105. + .30 * fall)) * exp(-fall / 420.) + .05 * bell((x - 40.) / 120.) * exp(-fall / 90.);
        vec2 on = thrown(x, y); light += on.x; warm += on.y;
      } else {
        // the floor lies away from the projector: there the picture bends, runs long and flat, and the stone mirrors a little of the wall
        vec2 on = thrown(x, 743. + down * .80), mirror = thrown(x + 14. * sin(down * .05), 743. - down * 1.5);
        float dim = .34 + .30 * exp(-down / 200.); light += on.x * dim + mirror.x * .14 * exp(-down / 120.); warm += on.y * dim * .6;
      }
      vec3 c = silk(light); c = mix(c, vec3(.92, .79, .56) * (.25 + .75 * light), clamp(warm, 0., 1.) * .62);
      if (down > 0.) { // the polished floor: what stands on it, drawn down
        float streak = .86 + .28 * hash(vec2(3., floor(down / 2.6))) * exp(-down / 60.);
        float seen = bell((x - 446.) / (24. + .24 * down)) + .42 * bell((x - 440.) / (110. + .3 * down)) * exp(-down / 45.) + .24 * bell((x - 248.) / (16. + .12 * down)) + .10 * bell((x - 588.) / (20. + .12 * down));
        c += vec3(.88, .70, .43) * seen * streak * (.80 * exp(-down / 62.) + .10 * exp(-down / 170.));
      }
      c += vec3(.50, .60, .44) * bell((at.y - sill) / (dot1 * .7)) * (.10 + .60 * bell((x - 440.) / 190.) + .22 * bell((x - 200.) / 160.)); // the floor's edge
      vec2 g = texelFetch(noise, ivec2(gl_FragCoord.xy), 0).rg * 2. - 1.;
      o = vec4(film(c, g.x, g.y, .6) + (hash(at) + hash(at + 57.) - 1.) / 255., 1.); // so that the dark has no rings
    }`;
  /** The room on `canvas`; null where the phone can't. `place` puts it round the door, `draw` lights it for a moment (seconds). Its doorway is open. */
  function room(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null; // the wall is the page's gradient there (css/app.css)
    const program = (text) => {
      const prog = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, text]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
      gl.linkProgram(prog);
      return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
    };
    const noise = program(NOISE), show = program(ROOM);
    if (!noise || !show) return null;
    const at = Object.fromEntries(['size', 'door', 'side', 'dot1', 't'].map((n) => [n, gl.getUniformLocation(show, n)])), onto = gl.createFramebuffer();
    let grain = null;
    return {
      place({ side, mid, at: high }) {
        const px = Math.min(root.devicePixelRatio || 1, 3), w = Math.round(canvas.clientWidth * px), h = Math.round(canvas.clientHeight * px);
        if (!w || !h || gl.isContextLost()) return false;
        canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h);
        if (grain) gl.deleteTexture(grain);
        grain = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, grain); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, onto); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, grain, 0);
        gl.useProgram(noise); gl.uniform2f(gl.getUniformLocation(noise, 'size'), w, h); gl.uniform1f(gl.getUniformLocation(noise, 'dot1'), px); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(show); gl.uniform2f(at.size, w, h); gl.uniform2f(at.door, mid * px, high * px); gl.uniform1f(at.side, side * px); gl.uniform1f(at.dot1, px);
        return true;
      },
      draw(t) { if (gl.isContextLost()) return; gl.uniform1f(at.t, t); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    };
  }
  root.Door = { make, room, folds };
})(window);
