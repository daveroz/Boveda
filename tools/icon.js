/* Budgetwise's icon: the vault's round door on a banknote's green, in soft pale steel, with a gold wheel.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * It is the lock's own door (js/vault.js) in its own proportions, made simpler, its rods and the wheel's rim thicker to be read small; the level
 * rod runs under the arm. One dark gap goes round every part, the door in its frame too. Every part is lit alike, white at its head and steel at its foot, with a soft edge, and shades what it lies on.
 * The themed icon is the same shapes in one colour.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const V = require('../js/vault.js'); // the door itself, shared with the app's lock
const { X, Y, RING, SPOKES, TILT, WHEEL, HUB, disc } = V, RIM = 9, ROD = 12; // the wheel's rim and the rods are thicker than the lock's, to be seen when small
const GAP = 6.5; // between any two parts that don't lie on each other
const PLACE = [272, 256], SIZE = 1; // what stands in the icon's middle: the wheel
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;
const box = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
const turned = (turn, from, to, w, r = 3) => ({ turn: turn - 90, d: box(X - w / 2, Y + from, w, to - from, r) }); // a bar from the middle outwards
const rod = (t) => [turned(t, WHEEL, V.REACH, ROD), turned(t, V.CATCH[0] - 2, V.CATCH[1] + 2, 28, 5)]; // with its catch on the frame
/** Round bars in pairs, one above the other: a gap is taken out where the two meet. */
const barrels = (list) => list.map(([x, y, w, h]) => { const long = h > 35, low = y > Y, up = long !== low; return { d: box(x - w / 2 - 1, y + (up ? GAP / 2 : 0), w + 2, h - GAP / 2, 5) }; });
const HINGES = barrels(V.HINGES), PIVOTS = barrels(V.PIVOTS);
const spoke = (_, i) => ({ turn: TILT + i * 360 / SPOKES - 90, d: `M${X - 5} ${Y + HUB - 3}h10L${X + 3.4} ${Y + WHEEL}h-6.8Z` });
const LEFT = V.HINGE + 12 + GAP; // where the arm begins, beside its hinges
const ARM = V.ARM.replace(/^M114 122/, `M${LEFT} 163V127a5,5 0 0 1 5,-5`).replace(/L114 390L114 349/, `L${LEFT + 5} 390a5,5 0 0 1 -5,-5V349`).replace(/L114 163Z$/, `L${LEFT} 163Z`);
const beyond = { d: box(0, 0, X - 125 - GAP / 2, 512, 1) }; // the door's sliver behind the arm would be too thin to see
const LAYERS = [ // back to front; turn: degrees about the door's middle; cut: what is taken out of all under it, with the gap around
  { paint: 'well', parts: [{ d: disc(RING[1] - 2) }], one: [], edge: 'none' }, // what shows in the gaps
  { paint: 'frame', parts: [{ d: disc(RING[1]) + disc(RING[0]) }] },
  { paint: 'door', parts: [{ d: disc(RING[0] - GAP) }], less: [beyond] },
  { paint: 'arm', parts: rod(180), cut: rod(180) }, // it runs through the arm
  { paint: 'arm', parts: [{ d: ARM }], cut: [{ d: ARM }] },
  { paint: 'arm', parts: [...rod(-45), ...rod(45)], cut: [...rod(-45), ...rod(45)] },
  { paint: 'arm', parts: [...HINGES, ...PIVOTS], cut: [...HINGES, ...PIVOTS] },
  { paint: 'gold', parts: [...Array.from({ length: SPOKES }, spoke), { d: disc(WHEEL + RIM / 2) + disc(WHEEL - RIM / 2) }, { d: disc(HUB) }], cut: [{ d: disc(WHEEL + RIM / 2) }], edge: 'gold' },
];
const down = (id, r, stops, lean = .25) => V.blend(id, `x1="${X - r * lean}" x2="${X + r * lean}" y1="${Y - r}" y2="${Y + r}"`, stops); // the light comes from above, a little from the left
/** How a part's edge takes the light: a thin bright line at its head, a thin dark one at its foot, its face a little darker toward the foot, and its shade on what is under it, close and wide. */
const edge = (id, light, dark, face, wide) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-20" y="-20" width="560" height="560" color-interpolation-filters="sRGB">
    ${[['l', 1.1, 1.7, .7, light, .95], ['d', -1.1, -1.8, 1, dark, .62], ['f', -2, -6, 6, dark, face]].map(([n, dx, dy, soft, c, much]) => `<feGaussianBlur in="SourceAlpha" stdDeviation="${soft}"/><feOffset dx="${dx}" dy="${dy}"/><feComposite in="SourceAlpha" operator="out" result="${n}0"/><feFlood flood-color="${c}" flood-opacity="${much}"/><feComposite in2="${n}0" operator="in" result="${n}"/>`).join('')}
    ${[['c', 1.4, 1.8, .6, 1.4, '#0C231A', .55], ['w', 0, 7, 3, 8, '#0B2019', wide]].map(([n, grow, soft, dx, dy, c, much]) => `<feMorphology in="SourceAlpha" operator="dilate" radius="${grow || .01}"/><feGaussianBlur stdDeviation="${soft}"/><feOffset dx="${dx}" dy="${dy}" result="${n}0"/><feFlood flood-color="${c}" flood-opacity="${much}"/><feComposite in2="${n}0" operator="in" result="${n}"/>`).join('')}
    <feMerge>${['w', 'c', 'SourceGraphic', 'f', 'd', 'l'].map((n) => `<feMergeNode in="${n}"/>`).join('')}</feMerge></filter>`;
const DEFS = `<defs>${V.blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#28553F'], [.45, '#15382A'], [1, '#05150E']])}
  <radialGradient id="beam" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(440 0) rotate(132) scale(360 105)"><stop offset="0" stop-color="#86CFAC" stop-opacity=".70"/><stop offset=".45" stop-color="#57A07F" stop-opacity=".24"/><stop offset="1" stop-color="#57A07F" stop-opacity="0"/></radialGradient>
  ${down('frame', 162, [[0, '#F6F8FA'], [.45, '#D6DFE6'], [1, '#93A5B1']])}
  ${down('door', 135, [[0, '#E9EEF2'], [.5, '#CAD5DD'], [1, '#93A5B1']])}
  ${down('arm', 165, [[0, '#FCFDFE'], [.35, '#EDF1F5'], [.62, '#CFDAE1'], [1, '#A0B1BC']])}
  ${down('well', 162, [[0, '#1F4633'], [1, '#0C2419']])}
  ${down('gold', 52, [[0, '#FBDD88'], [.45, '#EDBE66'], [1, '#D3984A']])}
  ${edge('steel', '#FFFFFF', '#4F6676', .30, .38)}
  ${edge('gold-edge', '#FFEDB8', '#B47A32', .12, .38)}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="13" stdDeviation="13" flood-color="#000" flood-opacity=".4"/></filter></defs>`;
const shape = ({ d, turn }, more) => `<path d="${d}" fill-rule="evenodd"${more}${turn === undefined ? '' : ` transform="rotate(${turn} ${X} ${Y})"`}/>`;
const all = (parts, more) => parts.map((p) => shape(p, more)).join(''), WHITE = ' fill="#FFF"';
const mask = (id, inner) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${inner}</mask>`, through = (id, fill) => `<rect width="512" height="512" fill="${fill}" mask="url(#${id})"/>`;
// the parts of a layer are one shape, so its light runs over them as a whole
const OUT = ` fill="#000" stroke="#000" stroke-width="${GAP * 2}" stroke-linejoin="round"`;
const cuts = LAYERS.map(({ cut }) => (cut ? all(cut, OUT) : ''));
const MARK = `<g transform="${ON}"><g filter="url(#shade)">${LAYERS.map(({ paint, parts, less = [], edge = 'steel' }, i) => `${mask('m' + i, all(parts, WHITE) + all(less, ' fill="#000"') + (i ? cuts.slice(i + 1).join('') : ''))}<g${edge === 'none' ? '' : ` filter="url(#${edge === 'gold' ? 'gold-edge' : edge})"`}>${through('m' + i, `url(#${paint})`)}</g>`).join('')}</g></g>`;
const ONE = `<g transform="${ON}">${mask('one', LAYERS.map(({ parts, one = parts, cut }, i) => (cut ? all(cut, OUT) : '') + all(one, WHITE)).join(''))}${through('one', '#FFF')}</g>`; // for themed icons
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/><rect x="-128" y="-128" width="768" height="768" fill="url(#beam)"/>';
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
