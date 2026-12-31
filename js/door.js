/*
 * The vault's door in three dimensions, for the lock (js/lock.js): the icon's door (js/vault.js), whose every part is a solid: a thick
 * door with a stepped plug and its bolts behind it, a yoke of an arm that lies on it, round hinges and pivots, two bars across it, and a wheel with handles. Steel and
 * gold reflect one light from the upper left, and each part throws its shadow on what is under it. Drawn with WebGL 2, only when
 * something changes: at rest it costs nothing. Under the lock's lamp each part shows what it is made of: a door turned on a lathe, a cast and painted
 * arm rubbed bare at its edges, machined bars and a polished brass wheel. Its units are the icon's, from the door's middle: x right, y up, z toward you.
 */
(function (root) {
  'use strict';
  const V = root.Vault, TAU = Math.PI * 2, FAR = 1250; // how far away the eye is
  const FACE = 0, ARM = 14, ROD = 23, TURN = 45; // how high the door's face, the arm's, the rods' middle and the wheel's stand
  const HINGE = V.HINGE - V.X, AXIS = 6; // the line the door swings on: its x and its z
  const [STEEL, DARK, BRIGHT, GOLD, HOLE, PLATE] = [0, 1, 2, 3, 4, 5];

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
  /** A hinge or a pivot: barrels one on the other, a hair apart. */
  const barrels = (out, list, z) => list.forEach(([x, y, w, h]) => {
    const top = V.Y - y, r = w / 2;
    bar(out, [x - V.X, top - h + 1, z], [x - V.X, top - 1, z], r, BRIGHT, 3);
    if (list.some((b) => b[0] === x && b[1] + b[3] === y)) bar(out, [x - V.X, top - 3, z], [x - V.X, top + 3, z], r - 3, HOLE, 0); // the pin between two
  });
  function solids() {
    const parts = { hinges: [], door: [], wheel: [], rods: [[], []], guides: [], bolts: [] }, R = V.DOOR;
    barrels(parts.hinges, V.HINGES, AXIS);
    lathe(parts.door, [[0, -64], [128, -64], [134, -58], [134, -30], [R - 5, -30], [R, -25], [R, -6], [R - 2, -2], [R - 6, FACE], [0, FACE]], [0, 0, 0], [0, 0, 1], STEEL, false, 160);
    plate(parts.door, about(V.YOKED), FACE, ARM, DARK, 3);
    barrels(parts.door, V.PIVOTS, 17);
    V.RODS.forEach((y, i) => {
      bar(parts.rods[i], [V.ENDS[0], y, ROD], [V.ENDS[1], y, ROD], V.ROD / 2, BRIGHT);
      for (const [from, to] of V.GUIDES) bar(parts.guides, [from, y, ROD], [to, y, ROD], 8.5, BRIGHT, 2);
      lathe(parts.door, [[V.BOSS, 0], [V.BOSS, 30], [V.BOSS - 2, 32], [0, 32]], [0, y, 0], [0, 0, 1], PLATE, false, 72);
    });
    for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * TAU, at = (r) => [r * Math.cos(a), r * Math.sin(a), -46]; bar(parts.bolts, at(110), at(150), 9, BRIGHT); }
    const w = parts.wheel;
    ring(w, V.WHEEL, V.RIM / 2, TURN, GOLD);
    lathe(w, [[0, 0], [8, 0], [8, 36], [V.WHEEL - 1, 38], [V.WHEEL - 1, 42], [0, 42]], [0, 0, 0], [0, 0, 1], GOLD, false, 60);
    lathe(w, [[7, 0], [7, 5], [4, 9], [0, 10]], [0, 0, 42], [0, 0, 1], GOLD, false, 40);
    for (let i = 0; i < V.SPOKES; i++) { // each handle: a pin, a swelling grip and a round end
      const a = (V.TILT + i * 360 / V.SPOKES) * Math.PI / 180;
      lathe(w, [[0, 0], [2.2, .1], [2.2, 7], [2.8, 8], [3.7, 11], [4.3, 15], [4.3, 19], [3.7, 23], [2.6, 25.5], [1.9, 26.3], [2.5, 27.4], [2.8, 28.8], [2.3, 30.2], [1.2, 31], [0, 31.2]], [(V.WHEEL - 1) * Math.cos(a), (V.WHEEL - 1) * Math.sin(a), TURN], [Math.cos(a), Math.sin(a), 0], GOLD, true, 24);
    }
    return parts;
  }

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
    uniform vec2 arm[48]; uniform int corners; uniform float red, group, open, above; uniform mat3 aside; uniform float pull; // group: 1 the door itself, -1 a bar across; aside: how the part is turned; pull: how far the bars are drawn back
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
    float gold(vec2 q, float h) { return under(abs(length(q) - ${V.WHEEL}.) - 4., h * .5) * under(length(q) - 21., h * .6) * mix(1., under(length(q) - 46., h), .4); } // the wheel's shadow; its handles turn, so theirs is a haze
    vec2 toward(vec2 p, float z) { return above > .5 ? clamp((lamp.xy - p) / max(lamp.z - z, 40.), -1.9, 1.9) : vec2(-.16, .42); }
    float shade(vec2 p, float z) { // the light falls from the upper left, or from the lamp: a shadow lies farther from it the higher its thing is
      vec2 l = toward(p, z); float s = 1., h;
      h = ${TURN}. - z; s *= gold(p + l * h, h);
      h = ${ROD}. - z; { vec2 q = p + l * h; q.y = abs(q.y) - ${V.RODS[0]}.; s *= under(min(box(q, vec2(${(V.ENDS[0] + V.ENDS[1]) / 2} - pull, 0.), vec2(${(V.ENDS[1] - V.ENDS[0]) / 2}, 5.)), box(vec2(abs(q.x) - 136., q.y), vec2(0.), vec2(12., 8.))), h * .7); if (z < 2.) s *= under(length(q) - ${V.BOSS}., 12.); }
      { vec2 q = p + l * 10.; q.y = abs(q.y); s *= under(box(q, vec2(0., 112.5), vec2(11.5, 46.5)), 12.); s *= under(box(q, vec2(${HINGE}., 131.), vec2(13., 36.)) + 60. * open, 12.); }
      if (z < ${ARM - 2}.) s *= under(plate(p + l * 14.), 12.);
      return s;
    }
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float iron(vec2 p) { return .35 * grain(p * .3) + .35 * grain(p * .95 + 7.) + .3 * grain(p * 2. + 19.); } // cast iron, under its paint
    float room(vec3 r) { // what the metal sees around it: a wide light above on the left, a strip on the left, a dark floor
      float up = dot(r, normalize(vec3(-.42, .72, .55)));
      return .30 + .50 * smoothstep(-.55, .95, up) + .62 * exp(-pow((dot(r, normalize(vec3(-.62, .28, .73))) - 1.) * 7., 2.)) + .20 * exp(-pow((r.x - .72) * 5., 2.)) * step(0., r.z);
    }
    void main() {
      vec3 n = normalize(way), v = normalize(vec3(0., 0., ${FAR}.) - world), glow = vec3(0.); int m = int(stuff + .5);
      if (m == ${DARK} && dot(way, vec3(0., 0., ${FAR}.) - world) < 0.) discard; // a side of the arm that faces away, seen edge-on, would show through as a line
      bool face = group > .5 && m == ${STEEL} && own.z > -.5 && own.z < .5; float wide = length(own.xy), lit = 1.;
      if (face) n = normalize(n + .16 * vec3(own.xy / ${V.DOOR}., 0.)); // a little domed, so the light runs over it
      if (group > .5 && m == ${DARK}) n = normalize(n + .10 * vec3((own.xy - vec2(-80., 0.)) / 130., 0.));
      float k = room(reflect(-v, n)), edge = pow(1. - max(dot(n, v), 0.), 4.);
      vec3 c = m == ${GOLD} ? mix(vec3(.40, .24, .05), vec3(1.05, .80, .38), smoothstep(.28, 1.05, k)) + vec3(.55, .48, .30) * smoothstep(1.02, 1.5, k)
        : m == ${DARK} ? mix(vec3(.17, .26, .20), vec3(.70, .84, .74), smoothstep(.25, 1.25, k))
        : m == ${HOLE} ? vec3(.10, .09, .05) * (.6 + k)
        : mix(vec3(.24, .34, .28), vec3(.92, .965, .93), smoothstep(.22, m == ${STEEL} ? .96 : 1.12, k));
      c += edge * .12;
      if (face) {
        float groove = abs(wide - ${V.DOOR - 19}.);
        lit = shade(own.xy, 0.);
        c *= mix(vec3(.50, .64, .55), vec3(1.), smoothstep(1.2, 2.8, groove)); // a groove all round
        float line = red * exp(-pow(groove / 4.6, 4.));
        c = mix(c, vec3(.06, .01, .02), line); glow = vec3(.86, .22, .30) * line; // the groove alone lights red
      } else if (group > .5 && m == ${DARK} && way.z > -.2) lit = shade(own.xy, own.z);
      if (m == ${STEEL} && own.z < -29.) c *= .72; // the plug, that the wall holds
      c *= mix(vec3(.10, .20, .15), vec3(1.), lit);
      if (above > .5) { // the lock's one lamp, over the door and a little before it: only what faces it is lit, and all else is nearly night
        // what each part is made of, in its surface: how it leans here (n), which way it was worked (along), how clean it is (gloss)
        vec3 along = vec3(0.); float gloss = 1., worn = 0., drawn = 0.;
        vec2 out2 = own.xy / max(wide, 1.);
        if (face) { // turned on a lathe: fine rings, and the lamp fans out across them
          float a = atan(own.y, own.x), rings = .6 * grain(vec2(wide * 1.5, a * 5.)) + .4 * grain(vec2(wide * .55 + 40., a * 2.));
          float cut = wide - ${V.DOOR - 19}.;
          n = normalize(n + aside * vec3(out2 * ((rings - .5) * .34 - .9 * sign(cut) * smoothstep(.6, 1.6, abs(cut)) * (1. - smoothstep(2.4, 3.4, abs(cut)))), 0.)); // and the groove is cut into it
          along = aside * vec3(-out2.y, out2.x, 0.); gloss = .62 + .76 * rings; drawn = 1.;
        } else if (m == ${DARK}) { // cast, painted, and rubbed bare along its edges
          float e = .7, c0 = iron(own.xy), rim = -plate(own.xy);
          n = normalize(n + aside * vec3(vec2(c0 - iron(own.xy + vec2(e, 0.)), c0 - iron(own.xy + vec2(0., e))) * .62, 0.));
          worn = smoothstep(.42, .62, grain(own.xy * .16 + 3.) * .6 + grain(own.xy * .9) * .4) * (1. - smoothstep(1., 6.5, rim)); gloss = .55 + .7 * c0;
        } else if (m == ${BRIGHT} || m == ${STEEL} || m == ${PLATE}) { // machined: marks around each bar
          float at2 = group < -.5 ? own.x : own.y, marks = .75 * grain(vec2(at2 * 2.1, 3.)) + .25 * grain(vec2(at2 * .5, 11.));
          n = normalize(n + aside * vec3(group < -.5 ? vec2(1., 0.) : vec2(0., 1.), 0.) * (marks - .5) * .22); gloss = .72 + .56 * marks;
        } else if (m == ${GOLD}) gloss = .62 + .62 * grain(own.xy * .11 + 5.) + .12 * grain(own.xy * 1.1); // polished, and handled
        vec3 to = vec3(${LAMP}) - world, l = normalize(to), h = normalize(l + v);
        vec3 base = m == ${GOLD} ? vec3(.95, .64, .22) : m == ${DARK} ? mix(vec3(.36, .52, .43) * (.84 + .3 * gloss), vec3(.80, .86, .80), worn) : m == ${HOLE} ? vec3(.05) : vec3(.80, .88, .83);
        if (m == ${BRIGHT} || m == ${PLATE}) { vec2 q = own.xy + toward(own.xy, own.z) * (${TURN}. - own.z); lit = gold(q, ${TURN}. - own.z); } // the wheel's shadow on the bars under it
        if (face) base *= mix(vec3(.45, .62, .52), vec3(1.), smoothstep(1.2, 2.8, abs(wide - ${V.DOOR - 19}.)));
        float across = world.x / (150. + .30 * (200. - world.y)), falls = 150000. / dot(to, to) * exp(-across * across * .8); // wider and fainter as it falls
        float dark = lit * lit, faces = max(dot(n, l), 0.), shine = max(dot(n, h), 0.), brushed = max(dot(n, normalize(h * vec3(1., .3, 1.))), 0.), fan = sqrt(max(1. - pow(dot(along, h), 2.), 0.)); // turned metal draws the lamp out into a line across its marks
        vec3 gleam = m == ${GOLD} ? vec3(1., .80, .42) : vec3(.92, 1., .95);
        c = base * (vec3(.030, .052, .043) + faces * falls * dark * 1.5 * mix(.5, 1., max(n.z, n.y)) * vec3(1., 1.02, .95)) + c * .05
          + gleam * falls * dark * step(.001, faces) * (.42 * pow(shine, 14.) + 1.3 * pow(shine, 80.) + (m == ${BRIGHT} || m == ${GOLD} ? .62 * pow(brushed, 40.) : 0.) + drawn * (.46 * pow(fan, 26.) + .34 * pow(fan, 160.))) * gloss * (m == ${HOLE} ? 0. : m == ${DARK} ? .42 + .8 * worn : face ? .8 : 1.)
          + vec3(.10, .16, .13) * edge * (.35 + .65 * smoothstep(-.4, 1., n.y));
        if (m == ${GOLD}) { // polished: it mirrors the lamp's light on the wall above it, and the dark everywhere else
          vec3 back = reflect(-v, n);
          c = c * mix(.62, 1., smoothstep(-.35, .55, back.y)) + vec3(1., .80, .42) * falls * dark * gloss * (.55 * smoothstep(.62, .80, back.y) * (1. - smoothstep(.93, 1., back.y)) + .10 * smoothstep(.45, .9, -back.y));
        }
        c = c / (1. + .32 * c);
        if (face) c = mix(c, vec3(.06, .01, .02), min(1., red * exp(-pow(abs(wide - ${V.DOOR - 19}.) / 4.6, 4.))));
      }
      o = vec4(c + glow, 1.);
    }`;

  const turnZ = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
  const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + i % 4] * b[(i >> 2) * 4 + k], 0));
  const swung = (t) => { const c = Math.cos(t), s = Math.sin(t); return times(times(shift(HINGE, 0, AXIS), [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]), shift(-HINGE, 0, -AXIS)); };

  /** Draws the door on `canvas`, a square `across` units wide; null where the phone can't. `show` takes the wheel's turn and the door's swing (radians),
   *  how far the rods are drawn back (units) and how red its groove is (0 to 1).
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
    const at = (n) => gl.getUniformLocation(prog, n), u = Object.fromEntries(['place', 'view', 'red', 'group', 'open', 'above', 'aside', 'pull', 'corners', 'arm'].map((n) => [n, at(n)]));
    const s = solids(), all = [], runs = {};
    const add = (name, list) => { runs[name] = [all.length / 7, list.length / 7]; for (const x of list) all.push(x); };
    add('hinges', s.hinges); add('door', s.door); add('guides', s.guides); add('bolts', s.bolts); add('wheel', s.wheel); s.rods.forEach((r, i) => add('rod' + i, r));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW);
    [[3, 0], [3, 12], [1, 24]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from); });
    const p = about(V.HALF);
    gl.uniform1f(u.above, above); gl.uniform1i(u.corners, p.length); gl.uniform2fv(u.arm, new Float32Array(p.flat()));
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
    let now = { turn: 0, swing: 0, back: 0, red: 0 };
    function show(next) {
      now = { ...now, ...next };
      const w = Math.round(canvas.clientWidth * Math.min(root.devicePixelRatio || 1, 3));
      if (!w || gl.isContextLost()) return;
      if (canvas.width !== w) canvas.width = canvas.height = w;
      gl.viewport(0, 0, w, w); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u.view, across / 2, across / 2); gl.uniform1f(u.red, now.red); gl.uniform1f(u.open, Math.min(1, Math.abs(now.swing) * 4)); gl.uniform1f(u.pull, now.back);
      const draw = (name, place, group) => { gl.uniformMatrix4fv(u.place, false, place); gl.uniformMatrix3fv(u.aside, false, [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => place[i])); gl.uniform1f(u.group, group); gl.drawArrays(gl.TRIANGLES, ...runs[name]); };
      const door = swung(now.swing);
      draw('hinges', shift(0, 0, 0), 0);
      draw('door', door, 1);
      const s = 1 - now.back / 420; // drawn in with the rods
      draw('bolts', times(door, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 0);
      draw('guides', door, -1);
      V.RODS.forEach((y, i) => draw('rod' + i, times(door, shift(-now.back, 0, 0)), -1));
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
        float ceiling = p.y - top - 7. * px;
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
      o = vec4(c + (hash(at) + hash(at + 57.) - 1.) / 255., 1.); // so that the dark has no rings
    }`;
  /** Draws the room on `canvas`, once: the page's own colour at its foot. `door`: its square and its middle, in the page's pixels. */
  function room(canvas, { side, mid, at }) {
    const px = Math.min(root.devicePixelRatio || 1, 3), w = Math.round(canvas.clientWidth * px), h = Math.round(canvas.clientHeight * px);
    if (!w || !h) return;
    const from = Object.assign(document.createElement('canvas'), { width: w, height: h }), gl = from.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return; // the wall is the page's gradient there (css/app.css)
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, ROOM]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) root.console.warn(gl.getShaderInfoLog(s)); }
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog); gl.viewport(0, 0, w, h);
      const at2 = (n) => gl.getUniformLocation(prog, n);
      gl.uniform2f(at2('size'), w, h); gl.uniform2f(at2('door'), mid * px, at * px); gl.uniform1f(at2('side'), side * px); gl.uniform1f(at2('dot1'), px);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(from, 0, 0);
    }
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext(); // it is only needed once
  }
  root.Door = { make, room };
})(window);
