/* Budgetwise's icon: a vault's round door, white, with its bolts and a gold handle, in a see-through frame on a banknote's green.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const DOOR = 'M100.0 256.0A156 156 0 1 0 412.0 256.0A156 156 0 1 0 100.0 256.0ZM156.0 256.0A100 100 0 1 0 356.0 256.0A100 100 0 1 0 156.0 256.0ZM363.2 305.4A12 12 0 1 0 387.2 305.4A12 12 0 1 0 363.2 305.4ZM293.4 375.2A12 12 0 1 0 317.4 375.2A12 12 0 1 0 293.4 375.2ZM194.6 375.2A12 12 0 1 0 218.6 375.2A12 12 0 1 0 194.6 375.2ZM124.8 305.4A12 12 0 1 0 148.8 305.4A12 12 0 1 0 124.8 305.4ZM124.8 206.6A12 12 0 1 0 148.8 206.6A12 12 0 1 0 124.8 206.6ZM194.6 136.8A12 12 0 1 0 218.6 136.8A12 12 0 1 0 194.6 136.8ZM293.4 136.8A12 12 0 1 0 317.4 136.8A12 12 0 1 0 293.4 136.8ZM363.2 206.6A12 12 0 1 0 387.2 206.6A12 12 0 1 0 363.2 206.6Z'; // its bolts and its middle are holes in it (even-odd)
const HANDLE = 'M225.0 256.0A31 31 0 1 0 287.0 256.0A31 31 0 1 0 225.0 256.0ZM246.0 256.0L266.0 256.0L266.0 190.0L246.0 190.0ZM239.0 190.0A17 17 0 1 0 273.0 190.0A17 17 0 1 0 239.0 190.0ZM261.0 247.3L251.0 264.7L308.2 297.7L318.2 280.3ZM296.2 289.0A17 17 0 1 0 330.2 289.0A17 17 0 1 0 296.2 289.0ZM261.0 264.7L251.0 247.3L193.8 280.3L203.8 297.7ZM181.8 289.0A17 17 0 1 0 215.8 289.0A17 17 0 1 0 181.8 289.0Z'; // a hub, three rods and their knobs
const FRAME = 'M158 74H354A84 84 0 0 1 438 158V354A84 84 0 0 1 354 438H158A84 84 0 0 1 74 354V158A84 84 0 0 1 158 74ZM106 256A150 150 0 1 0 406 256A150 150 0 1 0 106 256Z'; // open behind the door (even-odd)
const PLACE = [0, 0], SIZE = 1;
const ON = `translate(256 256) scale(${SIZE}) translate(${PLACE[0] - 256} ${PLACE[1] - 256})`;

const blend = (id, line, stops) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const DEFS = `<defs>${blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#1F5136'], [1, '#07170E']])}
  ${blend('white', 'x1="0" x2="0" y1="100" y2="412"', [[0, '#FFFFFF'], [.3, '#FFFFFF'], [.5, '#F9FDF9'], [.7, '#ECF7EE'], [.86, '#DBEFDF'], [1, '#C9E6D0']])}
  ${blend('gold', 'x1="196" y1="196" x2="316" y2="316"', [[0, '#FFE08C'], [1, '#C48A22']])}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".42"/></filter></defs>`;
const MARK = `<g transform="${ON}"><path d="${FRAME}" fill="#CDF3D3" fill-opacity=".28" fill-rule="evenodd"/>
  <path d="${DOOR}" fill="url(#white)" fill-rule="evenodd" filter="url(#shade)"/><path d="${HANDLE}" fill="url(#gold)" filter="url(#shade)"/></g>`;
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

/** The silhouette for themed icons, on the 108 grid: the frame see-through, as in the icon. */
function silhouette() {
  const k = 72 / 512, group = (inner) => `    <group android:translateX="${18 + 256 * k}" android:translateY="${18 + 256 * k}" android:scaleX="${(SIZE * k).toFixed(5)}" android:scaleY="${(SIZE * k).toFixed(5)}">
        <group android:translateX="${PLACE[0] - 256}" android:translateY="${PLACE[1] - 256}">\n${inner}\n        </group>\n    </group>`;
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the vault's door, drawn by tools/icon.js -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
${group(`            <path android:fillColor="#FFFFFFFF" android:fillAlpha="0.3" android:fillType="evenOdd" android:pathData="${FRAME}" />
            <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="${DOOR}" />
            <path android:fillColor="#FFFFFFFF" android:pathData="${HANDLE}" />`)}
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
