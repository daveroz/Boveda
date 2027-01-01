/*
 * The vault's door and its room for the native app, out of the web app's own (js/vault.js, js/door.js): every solid's
 * corners in one list, and the shaders word for word. They are taken from what js/door.js hands to WebGL, here a stand-in
 * that only writes it down.
 *   node tools/door.js <out folder> [<poses.json>]   poses: where each part stands at a few moments, for the tests
 */
'use strict';
const fs = require('fs'), path = require('path'), JS = path.join(__dirname, '../../js');
const root = { console, devicePixelRatio: 2 };
const load = (file) => new Function('window', 'self', 'module', fs.readFileSync(path.join(JS, file), 'utf8'))(root, root, undefined);
load('vault.js'); load('door.js');

const shaders = [], draws = [], set = {}; let solids = null, arm = null, place = null;
const gl = new Proxy({
  shaderSource: (_, text) => shaders.push(text.trim()), getShaderParameter: () => true, getProgramParameter: () => true, isContextLost: () => false,
  getUniformLocation: (_, name) => name, bufferData: (_, data) => { solids = data; }, uniform2fv: (_, data) => { arm = data; },
  uniform1f: (name, v) => { set[name] = v; }, uniform4fv: (name, v) => { set[name] = v; },
  uniformMatrix4fv: (_, flip, m) => { place = m; }, drawArrays: (_, from, n) => draws.push({ from, n, place, group: set.group }),
}, { get: (own, name) => own[name] || (name === name.toUpperCase() ? name : () => ({})) });
const canvas = { clientWidth: 100, width: 0, height: 0, getContext: () => gl };

const door = root.Door.make(canvas, 620, 1);
root.Door.room(canvas);
const [vertex, fragment, full, noise, , room, , mirror] = shaders;
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
for (const [name, text] of Object.entries({ vertex, fragment, full, noise, room, mirror })) fs.writeFileSync(path.join(out, name + '.glsl'), text + '\n');

// swung wide every part is drawn: the frame, the hinges, the door, what is on its other side, the rods and the wheel
door.show({ swing: 1.3, turn: 1, back: 10 });
const at = draws.slice(), rest = at.slice(-4), names = ['frame', 'hinges', 'door', 'back', 'crank', 'bolt', 'link'];
const runs = [...names.map((_, i) => at[i]), ...rest].flatMap((d) => [d.from, d.n]); // … then the three rods and the wheel
const n = solids.length / 7, file = Buffer.alloc(4 * (2 + runs.length + arm.length) + n * 20);
let k = 0; const int = (v) => { file.writeInt32LE(v, k); k += 4; }, real = (v) => { file.writeFloatLE(v, k); k += 4; }, short = (v) => { file.writeInt16LE(Math.round(v), k); k += 2; };
runs.forEach(int); int(arm.length / 2); arm.forEach(real); int(n);
for (let i = 0; i < n; i++) { // each corner: where it is, which way it faces (-32767 to 32767) and what it is made of
  const v = solids.subarray(i * 7, i * 7 + 7);
  for (const x of v.subarray(0, 3)) real(x);
  for (const x of v.subarray(3, 6)) short(x * 32767);
  short(v[6]);
}
fs.writeFileSync(path.join(out, 'solids.bin'), file);

if (process.argv[3]) {
  const poses = [{}, { turn: -2, back: 9, green: 1 }, { turn: -6, back: 18, swing: .2 }, { turn: -6.28, back: 18, swing: 1.1 }, { turn: 0, back: 0, red: 1, swing: 0 }].map((pose) => {
    draws.length = 0; door.show({ turn: 0, swing: 0, back: 0, red: 0, green: 0, ...pose });
    return { pose, draws: draws.map((d) => ({ from: d.from, n: d.n, group: d.group, place: d.place.map((x) => +x.toFixed(5)) })) };
  });
  fs.writeFileSync(process.argv[3], JSON.stringify({ poses, folds: [0, 1.5, 7, 40].map((t) => [t, ...root.Door.folds(t)]) }));
}
