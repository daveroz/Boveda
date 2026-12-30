/* Budgetwise's icon: a white wallet on the page's dark teal, two see-through notes behind it and a copper strap.
 *
 *     node tools/icon.js [<file.png>]      writes the app's icons, or one 512 px picture of it (needs Playwright and its Chromium)
 *
 * Its units are 512 across what launchers show, about the middle 72 dp of the adaptive icon's 108. The wallet stands where the eye
 * puts its middle, not where its box does: the strap and the notes stick out but weigh little.
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res');
const BODY = 'M154 184H340Q398 184 398 242V247H354Q307 247 307 295T354 343H398V346Q398 404 340 404H154Q96 404 96 346V242Q96 184 154 184Z';
const STRAP = 'M362 267H412Q440 267 440 295T412 323H362Q334 323 334 295T362 267Z';
const NOTES = [[170, 86, 200, 9, 270, 170], [146, 108, 196, -10, 244, 183]]; // left, top, width, turn and what it turns about; 150 tall, 30 at the corners
const PLACE = [3.7, -2.6], SIZE = 0.97; // to the eye's middle, by what each part weighs: its light and its area
const ON = `translate(256 256) scale(${SIZE}) translate(${PLACE[0] - 256} ${PLACE[1] - 256})`;

const blend = (id, line, stops) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${line}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const DEFS = `<defs>${blend('ground', 'x1="0" x2="0" y1="0" y2="512"', [[0, '#12403D'], [1, '#041514']])}
  ${blend('white', 'x1="0" x2="0" y1="184" y2="404"', [[0, '#FFFFFF'], [.3, '#FEFFFF'], [.5, '#F8FDFC'], [.7, '#E9F8F4'], [.86, '#D6F1EA'], [1, '#C3EBE1']])}
  ${blend('copper', 'x1="334" y1="267" x2="440" y2="323"', [[0, '#FFC07E'], [1, '#DE6A2E']])}
  <filter id="shade" filterUnits="userSpaceOnUse" x="-60" y="-60" width="640" height="640" color-interpolation-filters="sRGB"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".42"/></filter>
  <clipPath id="over"><rect x="0" y="0" width="512" height="200"/></clipPath></defs>`;
const note = ([x, y, w, turn, cx, cy], fill, much) => `<rect x="${x}" y="${y}" width="${w}" height="150" rx="30" transform="rotate(${turn} ${cx} ${cy})" fill="${fill}" fill-opacity="${much}"/>`;
const MARK = `<g transform="${ON}"><g clip-path="url(#over)">${note(NOTES[0], '#8FF0DC', .26)}${note(NOTES[1], '#B9FBEC', .46)}</g>
  <path d="${BODY}" fill="url(#white)" filter="url(#shade)"/><path d="${STRAP}" fill="url(#copper)" filter="url(#shade)"/></g>`;
const GROUND = '<rect x="-128" y="-128" width="768" height="768" fill="url(#ground)"/>';
const SHOWN = [0, 512], WHOLE = [-128, 768];

/** The silhouette for themed icons, on the 108 grid: the notes see-through, as in the icon. */
function silhouette() {
  const k = 72 / 512, group = (inner) => `    <group android:translateX="${18 + 256 * k}" android:translateY="${18 + 256 * k}" android:scaleX="${(SIZE * k).toFixed(5)}" android:scaleY="${(SIZE * k).toFixed(5)}">
        <group android:translateX="${PLACE[0] - 256}" android:translateY="${PLACE[1] - 256}">\n${inner}\n        </group>\n    </group>`;
  const card = ([x, y, w, turn, cx, cy], much) => `                <group android:rotation="${turn}" android:pivotX="${cx}" android:pivotY="${cy}">
                    <path android:fillColor="#FFFFFFFF" android:fillAlpha="${much}" android:pathData="M${x + 30},${y}h${w - 60}a30,30 0 0 1 30,30v90a30,30 0 0 1 -30,30h-${w - 60}a30,30 0 0 1 -30,-30v-90a30,30 0 0 1 30,-30z" />
                </group>`;
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- The themed icon's silhouette: the wallet, drawn by tools/icon.js -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
${group(`            <group>
                <clip-path android:pathData="M0,0h512v200h-512z" />
${card(NOTES[0], .3)}
${card(NOTES[1], .45)}
            </group>
            <path android:fillColor="#FFFFFFFF" android:pathData="${BODY}" />
            <path android:fillColor="#FFFFFFFF" android:pathData="${STRAP}" />`)}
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
