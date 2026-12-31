/*
 * The vault's door, drawn once for the app's icon (tools/icon.js) and for the lock that opens with a finger (js/lock.js).
 * Its units are the icon's: the door's middle, where the wheel turns, is at X, Y; its hinges stand on the line x = HINGE.
 * Each part can be drawn on its own, as on the lock the wheel turns, the rods draw back and the door swings.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Vault = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Its proportions are a real bank vault's: a frame in the wall, the door in it, an arm on hinges in the corners of a square just larger
  // than the frame, three rods from the middle to catches on the frame, and a thin wheel around a wide hub.
  const X = 272, Y = 256, HINGE = 114, RING = [145, 162], DOOR = 137; // the frame's inside and outside; the door's edge
  const YOKE = [ // the arm's upper half, from the door's middle, x right and y up: corners, and round ones with their radius
    [-158, 134], [-88, 134, 40], [-52, 117, 40], [0, 117], [0, 78], [-60, 78, 15], [-60, 0]], NOTCH = [[-125, 0], [-125, 93, 10], [-158, 93]];
  /** A line through corners, some of them rounded, as points close enough to look round. */
  function rounded(line) {
    return line.flatMap(([x, y, r], i) => {
      if (!r) return [[x, y]];
      const way = ([a, b]) => { const l = Math.hypot(a - x, b - y); return [(a - x) / l, (b - y) / l]; }, [a, b] = [way(line[i - 1]), way(line[i + 1])];
      const half = Math.acos(a[0] * b[0] + a[1] * b[1]) / 2, far = r / Math.tan(half), n = Math.max(4, Math.round((Math.PI - 2 * half) * 4.5));
      const c = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...c), o = [x + c[0] / l * r / Math.sin(half), y + c[1] / l * r / Math.sin(half)];
      const from = Math.atan2(y + a[1] * far - o[1], x + a[0] * far - o[0]), to = Math.atan2(y + b[1] * far - o[1], x + b[0] * far - o[0]), turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      return Array.from({ length: n + 1 }, (_, k) => [o[0] + r * Math.cos(from + turn * k / n), o[1] + r * Math.sin(from + turn * k / n)]);
    });
  }
  const right = rounded(YOKE).slice(0, -1), left = rounded(NOTCH).slice(1), flip = (l) => l.map(([x, y]) => [x, -y]).reverse();
  const HALF = [...right, [-60, -40], [-125, -40], ...left]; // the upper half, and a little more, for the shade on it (js/door.js)
  const YOKED = [...right, ...flip(right), ...flip(left), ...left], ARM = 'M' + YOKED.map(([x, y]) => `${+(X + x).toFixed(2)} ${+(Y - y).toFixed(2)}`).join('L') + 'Z';
  const HINGES = [[114, 91, 24, 31], [114, 122, 22, 46], [114, 344, 22, 46], [114, 390, 24, 31]], PIVOTS = [[272, 106, 21, 33], [272, 139, 21, 42], [272, 331, 21, 42], [272, 373, 21, 33]]; // x of the middle, top, width, height
  const RODS = [-45, 45, 180], ROD = 9, REACH = 163, GUIDE = [128, 145], CATCH = [151, 169]; // degrees; the rods' thickness and how far they go; the blocks that hold them on the door, and the catches on the frame
  const PLATES = [[0, 122], [0, -122]], BOLTS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [115, 123, 131].map((h) => [x * 14.5, y * h]))); // under the pivots, from the door's middle
  const WHEEL = 47, RIM = 5.8, HUB = 22, BASE = 27, SPOKES = 6, TILT = -12; // the wheel's ring and how thick it is, its hub, what the hub stands on, and its flat arms

  const blend = (id, line, stops, units = 'userSpaceOnUse') => `<linearGradient id="${id}" gradientUnits="${units}" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const ACROSS = 'x1="0" y1="0" x2="1" y2="0"', OWN = 'objectBoundingBox'; // a round bar's light, from one side of it to the other
  const drop = (id, dy, blur, much) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#000" flood-opacity="${much}"/></filter>`;
  /** The colours and shadows every part asks for by name: once in a page, or in a picture. */
  const DEFS = `${blend('v-door', 'x1="150" y1="90" x2="400" y2="420"', [[0, '#FFFFFF'], [.45, '#E6F1E8'], [.6, '#F8FCF9'], [1, '#B9D3BF']])}
    ${blend('v-arm', 'x1="100" y1="120" x2="270" y2="400"', [[0, '#F4FAF5'], [.45, '#D3E2D7'], [.65, '#EAF3EC'], [1, '#A9C4B0']])}
    ${blend('v-barrel', ACROSS, [[0, '#6F9079'], [.3, '#FFFFFF'], [.6, '#CFE0D3'], [1, '#5C7C66']], OWN)}
    ${blend('v-rod', ACROSS, [[0, '#8FB199'], [.35, '#FFFFFF'], [1, '#7F9F88']], OWN)}
    ${blend('v-spoke', ACROSS, [[0, '#B67C1C'], [.35, '#F0C468'], [1, '#A8721A']], OWN)}
    ${blend('v-gold', 'x1="170" y1="160" x2="340" y2="350"', [[0, '#FFDC8A'], [.45, '#E0A63A'], [.62, '#F6CC72'], [1, '#9A650F']])}
    ${drop('v-shade', 14, 14, .42)}${drop('v-near', 5, 5, .5)}`;

  const disc = (r) => `M${X - r} ${Y}A${r} ${r} 0 1 0 ${X + r} ${Y}A${r} ${r} 0 1 0 ${X - r} ${Y}Z`;
  /** A round bar from the door's middle outwards, at so many degrees. */
  const bar = (turn, from, to, w, fill) => `<rect x="${X - w / 2}" y="${Y + from}" width="${w}" height="${to - from}" rx="3" fill="url(#${fill})" transform="rotate(${turn - 90} ${X} ${Y})"/>`;
  const near = (inner) => `<g filter="url(#v-near)">${inner}</g>`;
  const barrel = ([x, y, w, h]) => near(`<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#v-barrel)"/>`);

  const ring = (a, b) => disc(a) + disc(b), box = (turn, from, to, w, fill, rx = 2) => `<rect x="${X - w / 2}" y="${Y + from}" width="${w}" height="${to - from}" rx="${rx}" fill="${fill}" transform="rotate(${turn - 90} ${X} ${Y})"/>`;
  const frame = `<path d="${ring(RING[1], RING[0])}" fill="url(#v-door)" fill-rule="evenodd" filter="url(#v-shade)"/><path d="${ring(RING[0], DOOR)}" fill="#5A4526" fill-rule="evenodd"/>${near(RODS.map((t) => box(t, CATCH[0], CATCH[1], 26, 'url(#v-rod)') + box(t, CATCH[0], CATCH[1], 10, '#2C4636')).join(''))}`;
  const nut = ([x, y]) => `<circle cx="${X + x}" cy="${Y - y}" r="3" fill="#7F9F88"/>`;
  const face = `<path d="${disc(DOOR)}" fill="url(#v-door)"/>${PLATES.map(([x, y]) => near(`<rect x="${X + x - 19}" y="${Y - y - 13}" width="38" height="26" rx="2" fill="url(#v-door)"/>`)).join('')}${BOLTS.map(nut).join('')}`;
  const groove = disc((RING[0] + DOOR) / 2), arm = `<path d="${ARM}" fill="url(#v-arm)" filter="url(#v-near)"/>`;
  const rod = (t) => near(bar(t, 8, REACH, ROD, 'v-rod'));
  const guides = RODS.map((t) => near(box(t, GUIDE[0], GUIDE[1], 18, 'url(#v-rod)'))).join('') + near(`<circle cx="${X}" cy="${Y}" r="${BASE}" fill="url(#v-door)"/>`);
  const hinges = HINGES.map(barrel).join(''), pivots = PIVOTS.map(barrel).join('');
  const spoke = (t) => `<path d="M${X - 5.5} ${Y + HUB - 2}h11L${X + 2.6} ${Y + WHEEL}h-5.2Z" fill="url(#v-spoke)" transform="rotate(${t - 90} ${X} ${Y})"/>`;
  const wheel = near(`${Array.from({ length: SPOKES }, (_, i) => spoke(TILT + i * 360 / SPOKES)).join('')}<path d="${ring(WHEEL + RIM / 2, WHEEL - RIM / 2)}" fill="url(#v-gold)" fill-rule="evenodd"/><circle cx="${X}" cy="${Y}" r="${HUB}" fill="url(#v-gold)"/><path d="${disc(18)}" fill="none" stroke="#9A650F"/><circle cx="${X}" cy="${Y}" r="5" fill="#9A650F"/>`);

  return { X, Y, HINGE, RING, DOOR, ARM, YOKED, HALF, HINGES, PIVOTS, RODS, ROD, REACH, GUIDE, CATCH, PLATES, BOLTS, WHEEL, RIM, HUB, BASE, SPOKES, TILT, DEFS, blend, disc, frame, face, groove, arm, rod, guides, hinges, pivots, wheel };
});
