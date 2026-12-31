/* Budgetwise's icon: the vault's round door on a banknote's green, all of it white, its parts told apart by the gaps between them, and a gold wheel.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * It is the lock's own door (js/vault.js), flat, drawn the way all of Nova's icons are: white that fades to a tint of the ground, one part in
 * the accent and a soft shade. The themed icon is the same drawing in one colour.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const V = require('../js/vault.js'); // the door itself, shared with the app's lock
const { X, Y, WHEEL, RIM, HUB, REACH, SPOKES, TILT, RING, disc } = V, BARRELS = [...V.HINGES, ...V.PIVOTS];
const PLACE = [272, 256], SIZE = 1.03; // what stands in the icon's middle: the wheel
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;
const box = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
const turned = (turn, from, to, w, r = 3) => ({ turn: turn - 90, d: box(X - w / 2, Y + from, w, to - from, r) }); // a bar from the middle outwards
const GAP = 6;
const LAYERS = [ // back to front, each cut out of what lies under it with a gap around it; turn: degrees about the door's middle
  [{ d: disc(RING[1]) + disc(RING[0] - 1) }, { d: disc(V.DOOR - 1) }],
  [{ d: V.ARM }],
  V.RODS.flatMap((t) => [turned(t, WHEEL, REACH, 12), turned(t, V.CATCH[0], V.CATCH[1], 26)]),
  BARRELS.map(([x, y, w, h]) => ({ d: box(x - w / 2 - 2, y + 2, w + 4, h - 4, 4) })),
];
const RIMS = disc(WHEEL + RIM / 2 + 1), WHEELS = [...Array.from({ length: SPOKES }, (_, i) => turned(TILT + i * 360 / SPOKES, 0, WHEEL, 8)), { d: RIMS + disc(WHEEL - RIM / 2 - 1) }, { d: disc(HUB - 4) }];
const DEFS = `<defs>${V.blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F5136'], [1, '#07170E']])}
  ${V.blend('white', `x1="0" x2="0" y1="${Y - 150}" y2="${Y + 165}"`, [[0, '#FFFFFF'], [.35, '#FDFEFD'], [.6, '#F1FAF4'], [.82, '#DDF1E5'], [1, '#CBE8D7']])}
  ${V.blend('accent', `x1="${X - 45}" x2="${X + 45}" y1="${Y - 50}" y2="${Y + 50}"`, [[0, '#FFDF92'], [1, '#D09A3A']])}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="13" stdDeviation="13" flood-color="#000" flood-opacity=".4"/></filter></defs>`;
const shape = ({ d, turn }, more) => `<path d="${d}" fill-rule="evenodd"${more}${turn === undefined ? '' : ` transform="rotate(${turn} ${X} ${Y})"`}/>`;
// parts of one light are one shape, so the light runs over them as a whole and none shades its neighbour
const all = (parts, more) => parts.map((p) => shape(p, more)).join(''), OUT = ` fill="#000" stroke="#000" stroke-width="${GAP * 2}" stroke-linejoin="round"`;
const MASKS = `<mask id="m-white" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${LAYERS.map((parts, i) => (i ? all(parts, OUT) : '') + all(parts, ' fill="#FFF"')).join('')}${shape({ d: RIMS }, OUT)}</mask>
  <mask id="m-accent" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${all(WHEELS, ' fill="#FFF"')}</mask>`;
const lit = (name, fill, more = '') => `<g${more}><rect width="512" height="512" fill="${fill}" mask="url(#m-${name})"/></g>`, SHADE = ' filter="url(#shade)"';
const MARK = `<g transform="${ON}">${MASKS}${lit('white', 'url(#white)', SHADE)}${lit('accent', 'url(#accent)', SHADE)}</g>`;
const ONE = `<g transform="${ON}">${MASKS}${lit('white', '#FFF')}${lit('accent', '#FFF')}</g>`; // for themed icons
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  const draw = async (file, px, { view = SHOWN, door = MARK, back = true, round = 0 }) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block;border-radius:${round * 100}%}</style><svg width="${px}" height="${px}" viewBox="${view[0]} ${view[0]} ${view[1]} ${view[1]}">${DEFS}${back ? GROUND : ''}${door}</svg>`);
    await page.screenshot({ path: file, omitBackground: true });
  };
  if (process.argv[2]) await draw(process.argv[2], 512, { round: .22 });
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
