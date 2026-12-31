/* Budgetwise's icon: a vault's round door on the app's deep green, in white, with a gold wheel.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * The lock's door (js/vault.js) in as few shapes as still say so: the frame, the door in it, one hinge in three blocks, three rods and the wheel.
 * As in Nova's other icons its parts are flat, white fading to a pale cool tint, one of them gold, and the door lies behind in the ground's own
 * green; each part's soft shade tells it from what is under it. The themed icon is the same shapes in one colour, with a gap round each.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108; the wheel turns at the middle.
 */
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const { blend } = require('../js/vault.js');
const O = 256, GAP = 7.5; // the middle; between two parts side by side
const FRAME = [166, 143], DOOR = FRAME[1] - GAP, WHEEL = 73, RIM = 14, HUB = 27, ARMS = 13; // radii, and how thick the wheel's rim and its four arms are
const HINGE = { left: -166, wide: 53, narrow: 43, tall: 138, low: 59 }; // its middle block, and the two above and below
const disc = (r) => `M${O - r} ${O}A${r} ${r} 0 1 0 ${O + r} ${O}A${r} ${r} 0 1 0 ${O - r} ${O}Z`;
const box = (x, y, w, h, r) => `M${O + x + r},${O + y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`; // x and y from the middle
const FREE = WHEEL + 15, ROD = 17; // where the rods end, clear of the wheel, and how thick they are
const rod = (turn) => [{ turn, d: box(FREE, -ROD / 2, 80, ROD, 7) }, { turn, d: box(159, -18.5, 35, 37, 7) }]; // with its catch on the frame
const HINGES = [box(HINGE.left, -HINGE.tall / 2, HINGE.wide, HINGE.tall, 6), box(HINGE.left, -HINGE.tall / 2 - GAP - HINGE.low, HINGE.narrow, HINGE.low, 6), box(HINGE.left, HINGE.tall / 2 + GAP, HINGE.narrow, HINGE.low, 6)].map((d) => ({ d }));
const BEYOND = { d: box(-256, -256, 256 + HINGE.left + HINGE.narrow - .5, 512, 0) }; // the frame ends under the hinge, not between its blocks
const LEVEL = { d: box(HINGE.left + 20, -13, -FREE - HINGE.left - 20, 26, 7) }; // the level rod, from under the hinge: thicker than the others, or it looks thinner, short as it is and beside so large a block
const LAYERS = [ // back to front; turn: degrees about the middle; less: what is taken out of a part
  { paint: 'door', parts: [{ d: disc(DOOR) }], one: [] },
  { paint: 'white', parts: [{ d: disc(FRAME[0]) + disc(FRAME[1]) }], less: [BEYOND] },
  { paint: 'white', parts: [LEVEL] },
  { paint: 'white', parts: HINGES, one: [...HINGES, LEVEL], whole: HINGES },
  { paint: 'white', parts: [...rod(-42), ...rod(42)] },
  { paint: 'gold', parts: [{ d: disc(WHEEL) + disc(WHEEL - RIM) }, { d: box(-WHEEL + 4, -ARMS / 2, 2 * WHEEL - 8, ARMS, 0) }, { d: box(-ARMS / 2, -WHEEL + 4, ARMS, 2 * WHEEL - 8, 0) }, { d: disc(HUB) }], whole: [{ d: disc(WHEEL) }] },
];
const fade = (id, r, stops) => blend(id, `x1="0" x2="0" y1="${O - r}" y2="${O + r}"`, stops);
const shade = (id, inner) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB">${inner}</filter>`;
const DEFS = `<defs>${blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F4F3F'], [.5, '#0E2B23'], [1, '#04110F']])}
  ${fade('white', 166, [[0, '#FFFFFF'], [.4, '#F6FAF9'], [1, '#C4D8D7']])}
  ${fade('door', DOOR, [[0, '#4E7F72'], [.5, '#3A6358'], [1, '#274B45']])}
  ${fade('gold', WHEEL, [[0, '#FFD98A'], [1, '#D9962B']])}
  ${shade('over', '<feDropShadow in="SourceGraphic" dx="0" dy="9" stdDeviation="9" flood-color="#020E0A" flood-opacity=".45" result="w"/><feDropShadow in="SourceAlpha" dx="0" dy="2" stdDeviation="2.6" flood-color="#020E0A" flood-opacity=".5" result="n"/><feMerge><feMergeNode in="w"/><feMergeNode in="n"/><feMergeNode in="SourceGraphic"/></feMerge>')}</defs>`;
const shape = ({ d, turn }, more) => `<path d="${d}" fill-rule="evenodd"${more}${turn === undefined ? '' : ` transform="rotate(${turn} ${O} ${O})"`}/>`;
const all = (parts, more) => parts.map((p) => shape(p, more)).join(''), WHITE = ' fill="#FFF"', BLACK = ' fill="#000"', AROUND = `${BLACK} stroke="#000" stroke-width="${GAP * 2}" stroke-linejoin="round"`;
const mask = (id, inner) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${inner}</mask>`, through = (id, fill) => `<rect width="512" height="512" fill="${fill}" mask="url(#${id})"/>`;
const SIZE = 1.09, sized = (inner) => `<g transform="translate(${O} ${O}) scale(${SIZE}) translate(${-O} ${-O})">${inner}</g>`; // as large as its corners allow in the circle a launcher cuts
const MARK = sized(LAYERS.map(({ paint, parts, less = [] }, i) => `${mask('m' + i, all(parts, WHITE) + all(less, BLACK))}<g${i ? ' filter="url(#over)"' : ''}>${through('m' + i, `url(#${paint})`)}</g>`).join(''));
const ONE = sized(mask('one', LAYERS.map(({ parts, one = parts, whole = one, less = [] }, i) => (i > 1 ? all(whole, AROUND) : '') + all(one, WHITE) + all(less, BLACK)).join('')) + through('one', '#FFF')); // for themed icons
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
