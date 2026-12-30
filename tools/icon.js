/* Budgetwise's icon: a vault's round door on a banknote's green, hung on a steel arm with two heavy hinges, a gold wheel at its middle and two bars across.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * The door is the lock's own, solid (js/door.js), pictured as it stands shut, so the icon and the lock are one thing in one light.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const V = require('../js/vault.js'); // the door itself, shared with the app's lock
const { X, Y, WHEEL, RIM, REACH, SPOKES, TILT, disc } = V, BARRELS = [...V.HINGES, ...V.PIVOTS];
const PLACE = [261, 256], SIZE = 0.95; // what stands in the icon's middle: between the wheel, as the eye goes to it, and the middle of the door with its hinges
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;
const DEFS = `<defs>${V.blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F5136'], [1, '#07170E']])}${V.DEFS}</defs>`;
const ACROSS = 440; // the square around the door that is pictured
const mark = (door) => `<g transform="${ON}"><image href="${door}" x="${X - ACROSS / 2}" y="${Y - ACROSS / 2}" width="${ACROSS}" height="${ACROSS}" filter="url(#v-shade)"/></g>`;
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

/** The silhouette for themed icons, on the 108 grid: one colour, so the door and its arm are half see-through and the rest is solid. */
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
${[solid(disc(V.DOOR) + disc(WHEEL + RIM / 2 + 5), even + ' android:fillAlpha="0.4"'),
    solid(disc(V.DOOR) + disc(150), even),
    solid(V.ARM, ' android:fillAlpha="0.6"'),
    ...V.RODS.map((y) => solid(box(X + V.ENDS[0], Y - y - 7, V.ENDS[1] - V.ENDS[0], 14, 3))),
    ...BARRELS.map(([x, y, w, h]) => solid(box(x - w / 2 - 2, y + 2, w + 4, h - 4, 4))),
    ...Array.from({ length: SPOKES }, (_, i) => turned(TILT + i * 360 / SPOKES, WHEEL, REACH, 9)),
    solid(disc(WHEEL + RIM / 2 + 1) + disc(WHEEL - RIM / 2 - 3), even), solid(disc(8))].join('\n')}
    </group>
</vector>
`;
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), page = await browser.newPage();
  await page.setContent('<canvas style="width:1760px;height:1760px"></canvas>');
  for (const f of ['vault', 'door']) await page.addScriptTag({ path: path.join(ROOT, `js/${f}.js`) });
  const MARK = mark(await page.evaluate((across) => { const c = document.querySelector('canvas'); window.Door.make(c, across).show({}); return c.toDataURL(); }, ACROSS));
  const draw = async (file, px, { view = SHOWN, door = true, back = true, round = 0 }) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block;border-radius:${round * 100}%}</style><svg width="${px}" height="${px}" viewBox="${view[0]} ${view[0]} ${view[1]} ${view[1]}">${DEFS}${back ? GROUND : ''}${door ? MARK : ''}</svg>`);
    await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map((i) => i.decode && i.decode())));
    await page.screenshot({ path: file, omitBackground: true });
  };
  if (process.argv[2]) await draw(process.argv[2], 512, { round: .22 });
  else {
    for (const [dpi, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
      const to = (name) => path.join(RES, `mipmap-${dpi}`, name + '.png');
      await draw(to('ic_launcher_foreground'), 108 * k, { view: WHOLE, back: false });
      await draw(to('ic_launcher_background'), 108 * k, { view: WHOLE, door: false });
      await draw(to('ic_launcher'), 48 * k, { round: .22 });
      await draw(to('ic_launcher_round'), 48 * k, { round: .5 });
    }
    for (const px of [192, 512]) await draw(path.join(ROOT, `assets/icon-${px}.png`), px, { round: .22 });
    await draw(path.join(ROOT, 'assets/icon-maskable-512.png'), 512, { view: WHOLE });
    fs.writeFileSync(path.join(RES, 'drawable/ic_launcher_monochrome.xml'), silhouette());
  }
  await browser.close();
})();
