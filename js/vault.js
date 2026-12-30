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
  const X = 272, Y = 256, HINGE = 118, DOOR = 162;
  const ARM = 'M120 128H208L240 160H280V198H232L212 218V294L232 314H280V352H240L208 384H120V316H142L156 302V210L142 196H120Z';
  const HINGES = [[118, 100, 44, 104], [118, 308, 44, 104]], PIVOTS = [[272, 88, 40, 100], [272, 324, 40, 100]]; // x of the middle, top, width, height
  const RODS = [-58, 58, 180], REACH = 130, WHEEL = 64, RIM = 16, SPOKES = 6; // degrees; how far the rods go; the wheel's radius, thickness and arms

  const blend = (id, line, stops, units = 'userSpaceOnUse') => `<linearGradient id="${id}" gradientUnits="${units}" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const ACROSS = 'x1="0" y1="0" x2="1" y2="0"', OWN = 'objectBoundingBox'; // a round bar's light, from one side of it to the other
  const drop = (id, dy, blur, much) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#000" flood-opacity="${much}"/></filter>`;
  /** The colours and shadows every part asks for by name: once in a page, or in a picture. */
  const DEFS = `${blend('v-door', 'x1="150" y1="90" x2="400" y2="420"', [[0, '#FFFFFF'], [.45, '#E6F1E8'], [.6, '#F8FCF9'], [1, '#B9D3BF']])}
    ${blend('v-arm', 'x1="100" y1="120" x2="270" y2="400"', [[0, '#A9C4B0'], [.45, '#7D9C87'], [.65, '#9DBAA5'], [1, '#5F7F6A']])}
    ${blend('v-barrel', ACROSS, [[0, '#6F9079'], [.3, '#FFFFFF'], [.6, '#CFE0D3'], [1, '#5C7C66']], OWN)}
    ${blend('v-rod', ACROSS, [[0, '#8FB199'], [.35, '#FFFFFF'], [1, '#7F9F88']], OWN)}
    ${blend('v-spoke', ACROSS, [[0, '#A66E12'], [.35, '#FFE09A'], [1, '#9A650F']], OWN)}
    ${blend('v-gold', 'x1="170" y1="160" x2="340" y2="350"', [[0, '#FFDC8A'], [.45, '#E0A63A'], [.62, '#F6CC72'], [1, '#9A650F']])}
    ${drop('v-shade', 14, 14, .42)}${drop('v-near', 5, 5, .5)}`;

  const disc = (r) => `M${X - r} ${Y}A${r} ${r} 0 1 0 ${X + r} ${Y}A${r} ${r} 0 1 0 ${X - r} ${Y}Z`;
  /** A round bar from the door's middle outwards, at so many degrees. */
  const bar = (turn, from, to, w, fill) => `<rect x="${X - w / 2}" y="${Y + from}" width="${w}" height="${to - from}" rx="3" fill="url(#${fill})" transform="rotate(${turn - 90} ${X} ${Y})"/>`;
  const near = (inner) => `<g filter="url(#v-near)">${inner}</g>`;
  const barrel = ([x, y, w, h]) => near(`<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="7" fill="url(#v-barrel)"/><rect x="${x - w / 2}" y="${y + h / 2 - 2.5}" width="${w}" height="5" fill="#2C4636" fill-opacity=".75"/>`);

  const face = `<path d="${disc(DOOR)}" fill="url(#v-door)" filter="url(#v-shade)"/><path d="${disc(DOOR - 19)}" fill="none" stroke="#8FB199" stroke-width="4"/>`;
  const groove = disc(DOOR - 19), arm = `<path d="${ARM}" fill="url(#v-arm)" stroke="url(#v-arm)" stroke-width="10" stroke-linejoin="round" filter="url(#v-near)"/>`;
  const rod = (t) => near(t === 180 ? bar(t, 10, 158, 15, 'v-rod')
    : bar(t, 4, REACH, 15, 'v-rod') + bar(t, REACH - 30, REACH - 4, 26, 'v-rod') + bar(t, REACH - 10, REACH + 16, 38, 'v-barrel'));
  const hinges = HINGES.map(barrel).join(''), pivots = PIVOTS.map(barrel).join('');
  const wheel = near(`${Array.from({ length: SPOKES }, (_, i) => bar(30 + i * 360 / SPOKES, 0, WHEEL, RIM * .8, 'v-spoke')).join('')}<path d="${disc(WHEEL + RIM / 2)}${disc(WHEEL - RIM / 2)}" fill="url(#v-gold)" fill-rule="evenodd"/><circle cx="${X}" cy="${Y}" r="${RIM * 1.15}" fill="url(#v-gold)"/><circle cx="${X}" cy="${Y}" r="${RIM * .45}" fill="#7A500C"/>`);

  return { X, Y, HINGE, DOOR, ARM, HINGES, PIVOTS, RODS, REACH, WHEEL, RIM, SPOKES, DEFS, blend, disc, plate: face + arm, face, groove, arm, rod, hinges, pivots, wheel };
});
