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
  // Its proportions are a real bank vault's: slim hinges in the corners of a square just larger than the door, a yoke of an arm, bars right across and a small wheel with long handles.
  const X = 272, Y = 256, HINGE = 116, DOOR = 162;
  const YOKE = [ // the arm's upper half, from the door's middle, x right and y up: corners, and round ones with their radius
    [-156, 135], [-93, 135, 46], [-59, 114, 46], [0, 114], [0, 70], [-55, 70, 16], [-55, 0]], NOTCH = [[-114, 0], [-114, 95, 18], [-156, 95]];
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
  const HALF = [...right, [-55, -40], [-114, -40], ...left]; // the upper half, and a little more, for the shade on it (js/door.js)
  const YOKED = [...right, ...flip(right), ...flip(left), ...left], ARM = 'M' + YOKED.map(([x, y]) => `${+(X + x).toFixed(2)} ${+(Y - y).toFixed(2)}`).join('L') + 'Z';
  const HINGES = [[116, 88, 30, 32], [116, 120, 25, 42], [116, 350, 25, 42], [116, 392, 30, 32]], PIVOTS = [[272, 97, 23, 44], [272, 141, 23, 49], [272, 322, 23, 49], [272, 371, 23, 44]]; // x of the middle, top, width, height
  const RODS = [47, -47], ROD = 11, ENDS = [-157, 170], GUIDES = [[-148, -124], [124, 148]], BOSS = 16; // the bars' heights, thickness and ends; what holds them on the door; the round plates that move them
  const WHEEL = 22, RIM = 7, REACH = 52, SPOKES = 8, TILT = 14; // the wheel's ring, how thick it is, how far its handles go, how many they are, and how far the first is turned

  const blend = (id, line, stops, units = 'userSpaceOnUse') => `<linearGradient id="${id}" gradientUnits="${units}" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const ACROSS = 'x1="0" y1="0" x2="1" y2="0"', OWN = 'objectBoundingBox'; // a round bar's light, from one side of it to the other
  const drop = (id, dy, blur, much) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#000" flood-opacity="${much}"/></filter>`;
  /** The colours and shadows every part asks for by name: once in a page, or in a picture. */
  const DEFS = `${blend('v-door', 'x1="150" y1="90" x2="400" y2="420"', [[0, '#FFFFFF'], [.45, '#E6F1E8'], [.6, '#F8FCF9'], [1, '#B9D3BF']])}
    ${blend('v-arm', 'x1="100" y1="120" x2="270" y2="400"', [[0, '#F4FAF5'], [.45, '#D3E2D7'], [.65, '#EAF3EC'], [1, '#A9C4B0']])}
    ${blend('v-barrel', ACROSS, [[0, '#6F9079'], [.3, '#FFFFFF'], [.6, '#CFE0D3'], [1, '#5C7C66']], OWN)}
    ${blend('v-rod', ACROSS, [[0, '#8FB199'], [.35, '#FFFFFF'], [1, '#7F9F88']], OWN)}
    ${blend('v-spoke', ACROSS, [[0, '#A66E12'], [.35, '#FFE09A'], [1, '#9A650F']], OWN)}
    ${blend('v-gold', 'x1="170" y1="160" x2="340" y2="350"', [[0, '#FFDC8A'], [.45, '#E0A63A'], [.62, '#F6CC72'], [1, '#9A650F']])}
    ${drop('v-shade', 14, 14, .42)}${drop('v-near', 5, 5, .5)}`;

  const disc = (r) => `M${X - r} ${Y}A${r} ${r} 0 1 0 ${X + r} ${Y}A${r} ${r} 0 1 0 ${X - r} ${Y}Z`;
  /** A round bar from the door's middle outwards, at so many degrees. */
  const bar = (turn, from, to, w, fill) => `<rect x="${X - w / 2}" y="${Y + from}" width="${w}" height="${to - from}" rx="3" fill="url(#${fill})" transform="rotate(${turn - 90} ${X} ${Y})"/>`;
  const near = (inner) => `<g filter="url(#v-near)">${inner}</g>`;
  const barrel = ([x, y, w, h]) => near(`<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#v-barrel)"/>`);

  const face = `<path d="${disc(DOOR)}" fill="url(#v-door)" filter="url(#v-shade)"/><path d="${disc(DOOR - 19)}" fill="none" stroke="#8FB199" stroke-width="4"/>`;
  const groove = disc(DOOR - 19), arm = `<path d="${ARM}" fill="url(#v-arm)" filter="url(#v-near)"/>`;
  const across = (y, [from, to], w) => `<rect x="${-w / 2}" y="${-to}" width="${w}" height="${to - from}" rx="2.5" fill="url(#v-barrel)" transform="translate(${X} ${Y - y}) rotate(90)"/>`;
  const rod = (y) => near(across(y, ENDS, ROD));
  const guides = RODS.map((y) => near(GUIDES.map((g) => across(y, g, 17)).join('') + `<circle cx="${X}" cy="${Y - y}" r="${BOSS}" fill="url(#v-door)"/>`)).join('');
  const hinges = HINGES.map(barrel).join(''), pivots = PIVOTS.map(barrel).join('');
  const spokes = Array.from({ length: SPOKES }, (_, i) => TILT + i * 360 / SPOKES);
  const wheel = near(`${spokes.map((t) => bar(t, WHEEL, REACH, 5, 'v-spoke') + bar(t, 31, REACH - 5, 7.5, 'v-spoke')).join('')}<circle cx="${X}" cy="${Y}" r="${WHEEL}" fill="#7A500C"/><path d="${disc(WHEEL + RIM / 2)}${disc(WHEEL - RIM / 2)}" fill="url(#v-gold)" fill-rule="evenodd"/><circle cx="${X}" cy="${Y}" r="6" fill="url(#v-gold)"/>`);

  return { X, Y, HINGE, DOOR, ARM, YOKED, HALF, HINGES, PIVOTS, RODS, ROD, ENDS, GUIDES, BOSS, WHEEL, RIM, REACH, SPOKES, TILT, DEFS, blend, disc, face, groove, arm, rod, guides, hinges, pivots, wheel };
});
