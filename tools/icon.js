/* Budgetwise's icon: the vault's round door on a banknote's green, in white, with a gold wheel.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * It is the lock's own door (js/vault.js) in its own proportions, made simpler, its rods and the wheel's rim thicker to be read small; the level
 * rod runs under the arm. Its parts are flat, white fading to a pale cool
 * tint, and one is gold; the door and its frame are as white as what lies on them, so each part's soft shade tells it from what is under it.
 * The themed icon is the same shapes in one colour, with a gap round each.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const V = require('../js/vault.js'); // the door itself, shared with the app's lock
const { X, Y, RING, SPOKES, TILT, WHEEL, HUB, disc } = V, RIM = 10.5, ROD = 14; // the wheel's rim and the rods are thicker than the lock's, to be seen when small
const GAP = 6.5; // between any two parts that don't lie on each other
const PLACE = [272, 256], SIZE = 1; // what stands in the icon's middle: the wheel
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;
const box = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
const turned = (turn, from, to, w, r = 3) => ({ turn: turn - 90, d: box(X - w / 2, Y + from, w, to - from, r) }); // a bar from the middle outwards
const rod = (t, from = WHEEL + RIM / 2 + GAP + 1) => [turned(t, from, V.REACH, ROD, 4), turned(t, V.CATCH[0] - 2, V.CATCH[1] + 2, 28, 5)]; // with its catch on the frame
/** Round bars in pairs, one above the other: a gap is taken out where the two meet. */
const barrels = (list) => list.map(([x, y, w, h]) => { const long = h > 35, low = y > Y, up = long !== low; return { d: box(x - w / 2 - 1, y + (up ? GAP / 2 : 0), w + 2, h - GAP / 2, 5) }; });
const HINGES = barrels(V.HINGES), PIVOTS = barrels(V.PIVOTS);
const spoke = (_, i) => ({ turn: TILT + i * 360 / SPOKES - 90, d: `M${X - 5} ${Y + HUB - 3}h10L${X + 3.4} ${Y + WHEEL}h-6.8Z` });
const LEFT_ARM = X - 125, END = X - 11.5 - GAP; // the arm's edge toward the level rod, and where it ends beside its pivots
const LEFT = V.HINGE + 12 + GAP; // where the arm begins, beside its hinges
const ARM = V.ARM.replace(/^M114 122/, `M${LEFT + 4} 163a4,4 0 0 1 -4,-4V127a5,5 0 0 1 5,-5`).replace(/L114 390L114 349/, `L${LEFT + 5} 390a5,5 0 0 1 -5,-5V353a4,4 0 0 1 4,-4`).replace(/L114 163Z$/, 'Z')
  .replace(/L272 139L272 178/, `L${END - 5} 139a5,5 0 0 1 5,5V173a5,5 0 0 1 -5,5`).replace(/L272 334L272 373/, `L${END - 5} 334a5,5 0 0 1 5,5V368a5,5 0 0 1 -5,5`);
const LAYERS = [ // back to front; turn: degrees about the door's middle; cut: what is taken out of the white under it, with the gap around
  { paint: 'white', parts: [{ d: disc(RING[1]) + disc(RING[0]) }] },
  { paint: 'white', parts: [{ d: disc(RING[0] - GAP) }] },
  { paint: 'white', parts: rod(180, X - LEFT_ARM + GAP), cut: rod(180, X - LEFT_ARM + GAP) }, // it runs through the arm
  { paint: 'white', parts: [{ d: ARM }], cut: [{ d: ARM }] },
  { paint: 'white', parts: [...rod(-45), ...rod(45)], cut: [...rod(-45), ...rod(45)] },
  { paint: 'white', parts: [...HINGES, ...PIVOTS], cut: [...HINGES, ...PIVOTS] },
  { paint: 'gold', parts: [...Array.from({ length: SPOKES }, spoke), { d: disc(WHEEL + RIM / 2) + disc(WHEEL - RIM / 2) }, { d: disc(HUB) }], cut: [{ d: disc(WHEEL + RIM / 2) }] },
];
const fade = (id, r, stops) => V.blend(id, `x1="0" x2="0" y1="${Y - r}" y2="${Y + r}"`, stops);
const DEFS = `<defs>${V.blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F4F3F'], [.5, '#0E2B23'], [1, '#04110F']])}
  ${fade('white', 165, [[0, '#FFFFFF'], [.4, '#F6FAF9'], [1, '#C4D8D7']])}
  ${fade('gold', 52, [[0, '#FFD98A'], [1, '#D9962B']])}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="13" stdDeviation="13" flood-color="#000" flood-opacity=".4"/></filter>
<filter id="over" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow in="SourceGraphic" dx="0" dy="8" stdDeviation="8" flood-color="#020E0A" flood-opacity=".5" result="w"/><feDropShadow in="SourceAlpha" dx="0" dy="2" stdDeviation="2.6" flood-color="#020E0A" flood-opacity=".66" result="n"/><feMerge><feMergeNode in="w"/><feMergeNode in="n"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
const shape = ({ d, turn }, more) => `<path d="${d}" fill-rule="evenodd"${more}${turn === undefined ? '' : ` transform="rotate(${turn} ${X} ${Y})"`}/>`;
const all = (parts, more) => parts.map((p) => shape(p, more)).join(''), WHITE = ' fill="#FFF"';
const mask = (id, inner) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${inner}</mask>`, through = (id, fill) => `<rect width="512" height="512" fill="${fill}" mask="url(#${id})"/>`;
const OUT = ` fill="#000" stroke="#000" stroke-width="${GAP * 2}" stroke-linejoin="round"`;
const cuts = LAYERS.map(({ cut }) => (cut ? all(cut, OUT) : ''));
const BEHIND = 2; // the door and its frame: whole, with the rest lying on them
const drawn = LAYERS.map(({ paint, parts }, i) => mask('m' + i, all(parts, WHITE) + (i < BEHIND ? '' : cuts.slice(i + 1).join(''))) + through('m' + i, `url(#${paint})`));
const WELL = `<path d="${disc(WHEEL - 1)}" fill="url(#ground)"/>`; // dark behind the wheel, so that its gold is seen
const MARK = `<g transform="${ON}"><g filter="url(#shade)">${drawn.slice(0, BEHIND).join('')}</g>${WELL}<g filter="url(#over)">${drawn.slice(BEHIND, -1).join('')}</g><g filter="url(#over)">${drawn[drawn.length - 1]}</g></g>`;
const ONE = `<g transform="${ON}">${mask('one', LAYERS.map(({ parts, one = parts, cut }, i) => (cut ? all(cut, OUT) : '') + all(one, WHITE)).join(''))}${through('one', '#FFF')}</g>`; // for themed icons
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  const draw = async (file, px, { view = SHOWN, door = MARK, back = true, round = 0 }) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block;border-radius:${round * 100}%}</style><svg width="${px}" height="${px}" viewBox="${view[0]} ${view[0]} ${view[1]} ${view[1]}">${DEFS}${back ? GROUND : ''}${door}</svg>`);
    await page.screenshot({ path: file, omitBackground: true });
  };
  if (process.argv[2]) await draw(process.argv[2], +process.argv[3] || 512, { round: .22 });
  else {
    for (const [dpi, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
      const to = (name) => path.join(RES, `mipmap-${dpi}`, name + '.png');
      await draw(to('ic_launcher_foreground'), 108 * k, { view: WHOLE, back: false });
      await draw(to('ic_launcher_background'), 108 * k, { view: WHOLE, door: '' });
      await draw(to('ic_launcher_monochrome'), 108 * k, { view: WHOLE, back: false, door: ONE });
      await draw(to('ic_launcher'), 48 * k, { round: .22 });
      await draw(to('ic_launcher_round'), 48 * k, { round: .5 });
    }
    for (const px of [192, 512]) await draw(path.join(ROOT, `assets/icon-${px}.png`), px, { round: .22 });
    await draw(path.join(ROOT, 'assets/icon-maskable-512.png'), 512, { view: WHOLE });
  }
  await browser.close();
})();
