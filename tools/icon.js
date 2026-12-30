/* Budgetwise's icon: a vault's round door on a banknote's green, hung on a steel arm with two heavy hinges, a gold wheel at its middle and three rods.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
// The door in its own units: its middle, where the wheel turns, is at X, Y
const X = 272, Y = 256;
const PLACE = [267, 256], SIZE = 1.1; // what stands in the icon's middle: the wheel, as the eye goes to it, but for the little the hinges stick out
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;

const blend = (id, line, stops, units = 'userSpaceOnUse') => `<linearGradient id="${id}" gradientUnits="${units}" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const ACROSS = 'x1="0" y1="0" x2="1" y2="0"', OWN = 'objectBoundingBox'; // a round bar's light, from one side of it to the other
const drop = (id, dy, blur, much) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#000" flood-opacity="${much}"/></filter>`;
const DEFS = `<defs>${blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F5136'], [1, '#07170E']])}
  ${blend('door', 'x1="150" y1="90" x2="400" y2="420"', [[0, '#FFFFFF'], [.45, '#E6F1E8'], [.6, '#F8FCF9'], [1, '#B9D3BF']])}
  ${blend('arm', 'x1="100" y1="120" x2="270" y2="400"', [[0, '#A9C4B0'], [.45, '#7D9C87'], [.65, '#9DBAA5'], [1, '#5F7F6A']])}
  ${blend('barrel', ACROSS, [[0, '#6F9079'], [.3, '#FFFFFF'], [.6, '#CFE0D3'], [1, '#5C7C66']], OWN)}
  ${blend('rod', ACROSS, [[0, '#8FB199'], [.35, '#FFFFFF'], [1, '#7F9F88']], OWN)}
  ${blend('spoke', ACROSS, [[0, '#A66E12'], [.35, '#FFE09A'], [1, '#9A650F']], OWN)}
  ${blend('gold', 'x1="170" y1="160" x2="340" y2="350"', [[0, '#FFDC8A'], [.45, '#E0A63A'], [.62, '#F6CC72'], [1, '#9A650F']])}
  ${drop('shade', 14, 14, .42)}${drop('near', 5, 5, .5)}</defs>`;

const disc = (r) => `M${X - r} ${Y}A${r} ${r} 0 1 0 ${X + r} ${Y}A${r} ${r} 0 1 0 ${X - r} ${Y}Z`;
const ARM = 'M114 124H196C222 124 222 152 244 152H284V206H232A18 18 0 0 0 214 224V288A18 18 0 0 0 232 306H284V360H244C222 360 222 388 196 388H114V316H140A16 16 0 0 0 156 300V212A16 16 0 0 0 140 196H114Z';
const BARRELS = [[118, 100, 44, 104], [118, 308, 44, 104], [272, 88, 40, 100], [272, 324, 40, 100]]; // its two hinges, and the pivots at the door's middle: x of the middle, top, width, height
const RODS = [-58, 58], REACH = 130, WHEEL = 64, RIM = 16, SPOKES = 6; // degrees; how far the rods go; the wheel's radius, thickness and arms
const bar = (turn, from, to, w, fill) => { // a round bar from the door's middle outwards, at so many degrees
  return `<rect x="${X - w / 2}" y="${Y + from}" width="${w}" height="${to - from}" rx="3" fill="url(#${fill})" transform="rotate(${turn - 90} ${X} ${Y})"/>`;
};
const near = (inner) => `<g filter="url(#near)">${inner}</g>`;
const MARK = `<g transform="${ON}"><path d="${disc(162)}" fill="url(#door)" filter="url(#shade)"/><path d="${disc(143)}" fill="none" stroke="#8FB199" stroke-width="4"/>
  <path d="${ARM}" fill="url(#arm)" filter="url(#near)"/>
  ${RODS.map((t) => near(bar(t, 4, REACH, 15, 'rod') + bar(t, REACH - 30, REACH - 4, 26, 'rod') + bar(t, REACH - 10, REACH + 16, 38, 'barrel'))).join('')}${near(bar(180, 10, 158, 15, 'rod'))}
  ${BARRELS.map(([x, y, w, h]) => near(`<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="${w * .36}" fill="url(#barrel)"/><rect x="${x - w / 2}" y="${y + h / 2 - 2.5}" width="${w}" height="5" fill="#2C4636" fill-opacity=".75"/>`)).join('')}
  ${near(`${Array.from({ length: SPOKES }, (_, i) => bar(30 + i * 360 / SPOKES, 0, WHEEL, RIM * .8, 'spoke')).join('')}<path d="${disc(WHEEL + RIM / 2)}${disc(WHEEL - RIM / 2)}" fill="url(#gold)" fill-rule="evenodd"/><circle cx="${X}" cy="${Y}" r="${RIM * 1.15}" fill="url(#gold)"/><circle cx="${X}" cy="${Y}" r="${RIM * .45}" fill="#7A500C"/>`)}</g>`;
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

/** The silhouette for themed icons, on the 108 grid: one colour, so the door and its arm are see-through and the rest is solid. */
function silhouette() {
  const k = 72 / 512 * SIZE, full = 'android:fillColor="#FFFFFFFF"';
  const solid = (d, more = '') => `        <path ${full}${more} android:pathData="${d}" />`;
  const box = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
  const turned = (turn, from, to, w) => `        <group android:rotation="${turn - 90}" android:pivotX="${X}" android:pivotY="${Y}">\n    ${solid(box(X - w / 2, Y + from, w, to - from, 3))}\n        </group>`;
  const even = ' android:fillType="evenOdd"';
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the vault's door, drawn by tools/icon.js -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${+(54 - PLACE[0] * k).toFixed(3)}" android:translateY="${+(54 - PLACE[1] * k).toFixed(3)}" android:scaleX="${k.toFixed(5)}" android:scaleY="${k.toFixed(5)}">
${[solid(disc(162) + disc(WHEEL + RIM / 2 + 8), even + ' android:fillAlpha="0.4"'),
    solid(disc(162) + disc(150), even),
    ...RODS.flatMap((t) => [turned(t, WHEEL + 18, REACH, 15), turned(t, REACH - 14, REACH + 14, 36)]), turned(180, WHEEL + 18, 150, 15),
    ...BARRELS.map(([x, y, w, h]) => solid(box(x - w / 2, y, w, h, 14))),
    ...Array.from({ length: SPOKES }, (_, i) => turned(30 + i * 360 / SPOKES, 0, WHEEL, 11)),
    solid(disc(WHEEL + RIM / 2) + disc(WHEEL - RIM / 2), even), solid(disc(18))].join('\n')}
    </group>
</vector>
`;
}

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  const draw = async (file, px, { view = SHOWN, mark = true, back = true, round = 0 }) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block;border-radius:${round * 100}%}</style><svg width="${px}" height="${px}" viewBox="${view[0]} ${view[0]} ${view[1]} ${view[1]}">${DEFS}${back ? GROUND : ''}${mark ? MARK : ''}</svg>`);
    await page.screenshot({ path: file, omitBackground: true });
  };
  if (process.argv[2]) await draw(process.argv[2], 512, { round: .22 });
  else {
    for (const [dpi, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
      const to = (name) => path.join(RES, `mipmap-${dpi}`, name + '.png');
      await draw(to('ic_launcher_foreground'), 108 * k, { view: WHOLE, back: false });
      await draw(to('ic_launcher_background'), 108 * k, { view: WHOLE, mark: false });
      await draw(to('ic_launcher'), 48 * k, { round: .22 });
      await draw(to('ic_launcher_round'), 48 * k, { round: .5 });
    }
    for (const px of [192, 512]) await draw(path.join(ROOT, `assets/icon-${px}.png`), px, { round: .22 });
    await draw(path.join(ROOT, 'assets/icon-maskable-512.png'), 512, { view: WHOLE });
    fs.writeFileSync(path.join(RES, 'drawable/ic_launcher_monochrome.xml'), silhouette());
  }
  await browser.close();
})();
