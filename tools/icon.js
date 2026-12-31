/* Budgetwise's icon: the vault's round door on a banknote's green: a white frame, its hinges and three rods, a gold wheel, on a solid door and its arm.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * It is the lock's own door (js/vault.js), flat, drawn the way all of Nova's icons are: white that fades to a tint of the ground, one part in
 * the accent, quieter parts behind and a soft shade; only here those are solid, as a vault is. The themed icon is the same drawing in one colour.
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const V = require('../js/vault.js'); // the door itself, shared with the app's lock
const { X, Y, WHEEL, RIM, HUB, REACH, SPOKES, TILT, RING, disc } = V, BARRELS = [...V.HINGES, ...V.PIVOTS];
const PLACE = [272, 256], SIZE = 1.03; // what stands in the icon's middle: the wheel
const ON = `translate(256 256) scale(${SIZE}) translate(${-PLACE[0]} ${-PLACE[1]})`;
const box = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
const turned = (turn, from, to, w, r = 3) => ({ turn: turn - 90, d: box(X - w / 2, Y + from, w, to - from, r) }); // a bar from the middle outwards
const PARTS = [ // back to front; turn: degrees about the door's middle; much: how much of it shows in the themed icon, which has one colour
  { fill: 'door', much: .4, d: disc(V.DOOR), cut: disc(WHEEL + RIM / 2 + 5) },
  { fill: 'arm', much: .6, d: V.ARM },
  { fill: 'white', d: disc(RING[1]) + disc(RING[0]) },
  ...V.RODS.flatMap((t) => [turned(t, WHEEL + 8, REACH, 12), turned(t, V.CATCH[0], V.CATCH[1], 26)]).map((p) => ({ fill: 'white', ...p })),
  ...BARRELS.map(([x, y, w, h]) => ({ fill: 'white', d: box(x - w / 2 - 2, y + 2, w + 4, h - 4, 4) })),
  ...Array.from({ length: SPOKES }, (_, i) => ({ fill: 'accent', ...turned(TILT + i * 360 / SPOKES, 0, WHEEL, 8) })),
  { fill: 'accent', d: disc(WHEEL + RIM / 2 + 1) + disc(WHEEL - RIM / 2 - 1) }, { fill: 'accent', d: disc(HUB - 4) },
];
const DEFS = `<defs>${V.blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F5136'], [1, '#07170E']])}
  ${V.blend('door', `x1="0" x2="0" y1="${Y - 137}" y2="${Y + 137}"`, [[0, '#86B39A'], [1, '#4C7F66']])}
  ${V.blend('arm', `x1="0" x2="0" y1="${Y - 125}" y2="${Y + 125}"`, [[0, '#CDE6D8'], [1, '#93C2AA']])}
  ${V.blend('white', `x1="0" x2="0" y1="${Y - 150}" y2="${Y + 165}"`, [[0, '#FFFFFF'], [.35, '#FDFEFD'], [.6, '#F1FAF4'], [.82, '#DDF1E5'], [1, '#CBE8D7']])}
  ${V.blend('accent', `x1="${X - 45}" x2="${X + 45}" y1="${Y - 50}" y2="${Y + 50}"`, [[0, '#FFDF92'], [1, '#D09A3A']])}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="13" stdDeviation="13" flood-color="#000" flood-opacity=".4"/></filter></defs>`;
const shape = ({ d, turn }, more) => `<path d="${d}" fill-rule="evenodd"${more}${turn === undefined ? '' : ` transform="rotate(${turn} ${X} ${Y})"`}/>`;
// parts of one light are one shape, so the light runs over them as a whole and none shades its neighbour
const lit = (fill) => `<mask id="m-${fill}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${PARTS.filter((p) => p.fill === fill).map((p) => shape(p, ' fill="#FFF"')).join('')}</mask>
  <g filter="url(#shade)"><rect width="512" height="512" fill="url(#${fill})" mask="url(#m-${fill})"/></g>`;
const MARK = `<g transform="${ON}">${lit('door')}${lit('arm')}${lit('white')}${lit('accent')}</g>`;
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

/** The silhouette for themed icons, on the 108 grid: one colour, so the door and its arm are half see-through, and the wheel stands in a gap. */
function silhouette() {
  const k = 72 / 512 * SIZE;
  const path = ({ d, turn, much, cut = '' }) => {
    const p = `        <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd"${much ? ` android:fillAlpha="${much}"` : ''} android:pathData="${d + cut}" />`;
    return turn === undefined ? p : `        <group android:rotation="${turn}" android:pivotX="${X}" android:pivotY="${Y}">\n    ${p}\n        </group>`;
  };
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the vault's door, drawn by tools/icon.js -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${+(54 - PLACE[0] * k).toFixed(3)}" android:translateY="${+(54 - PLACE[1] * k).toFixed(3)}" android:scaleX="${k.toFixed(5)}" android:scaleY="${k.toFixed(5)}">
${PARTS.map(path).join('\n')}
    </group>
</vector>
`;
}

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  const draw = async (file, px, { view = SHOWN, door = true, back = true, round = 0 }) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block;border-radius:${round * 100}%}</style><svg width="${px}" height="${px}" viewBox="${view[0]} ${view[0]} ${view[1]} ${view[1]}">${DEFS}${back ? GROUND : ''}${door ? MARK : ''}</svg>`);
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
