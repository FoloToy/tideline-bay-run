// 听潮 · 深蓝之约：web assets built by tools/build_fishing_assets.py.
// Loads every .glb.gz through the game's own FishLibrary (gzip + 16-bit
// dequantisation) and checks that each fish still finds its three mouth hook
// points. With the source repository as argument it also loads the original
// GLBs and compares every vertex and hook point.
//   node tests/fishing-assets.cjs [path/to/ai-passport-fishing]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dist = path.join(__dirname, '../site/dist');
const assets = path.join(dist, 'fishing/assets/models');
const source = process.argv[2] && path.join(process.argv[2], 'assets/models');

const quiet = {...console, warn: () => {}};
const context = vm.createContext({console: quiet, atob, Blob, Response, DecompressionStream, TextDecoder, Uint8Array, DataView, ArrayBuffer, Math, JSON, Map, Promise, Error, Number, Object, Array});
context.window = context;
context.self = context;
context.createImageBitmap = async () => ({width: 1, height: 1});
context.fetch = async url => {
  const local = url.startsWith('assets/') ? path.join(dist, 'fishing', url) : url;
  if (!fs.existsSync(local)) return {ok: false};
  const bytes = fs.readFileSync(local);
  return {ok: true, body: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)};
};
vm.runInContext(fs.readFileSync(path.join(dist, 'badminton/assets/three.min.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(dist, 'fishing/fish-assets.js'), 'utf8'), context);

async function original(kind, id) {
  const bytes = fs.readFileSync(path.join(source, kind, id + '.glb'));
  context.LAKESIDE_ASSETS = {[kind]: {[id]: bytes.toString('base64')}};
  try { return await new context.FishLibrary(kind).load(id); } finally { delete context.LAKESIDE_ASSETS; }
}

(async () => {
  let worstVertex = 0, worstHook = 0, models = 0;
  for (const kind of ['fish', 'coast', 'props']) {
    for (const file of fs.readdirSync(path.join(assets, kind)).filter(name => name.endsWith('.glb.gz')).sort()) {
      const id = file.replace(/\.glb\.gz$/, '');
      const web = await new context.FishLibrary(kind).load(id);
      models++;
      assert.ok(web.children.length > 0, id + ' has meshes');
      if (kind === 'fish') {
        assert.equal(web.userData.mouth.length, 3, id + ' has three hook points');
        for (const hook of web.userData.mouth) assert.ok([hook.point.x, hook.point.y, hook.point.z].every(Number.isFinite), id + ' hook point');
      }
      if (!source) continue;
      const ref = await original(kind, id);
      assert.equal(ref.children.length, web.children.length, id + ' mesh count');
      ref.children.forEach((mesh, m) => {
        const a = mesh.geometry, b = web.children[m].geometry;
        assert.deepEqual(Array.from(a.index.array), Array.from(b.index.array), id + ' indices');
        for (const name of Object.keys(a.attributes)) {
          const x = a.attributes[name].array, y = b.attributes[name].array;
          assert.equal(x.length, y.length, id + ' ' + name + ' length');
          let span = 1e-9;
          for (let i = 0; i < x.length; i++) span = Math.max(span, Math.abs(x[i]));
          for (let i = 0; i < x.length; i++) worstVertex = Math.max(worstVertex, Math.abs(x[i] - y[i]) / span);
        }
      });
      if (kind === 'fish') ref.userData.mouth.forEach((hook, i) => {
        worstHook = Math.max(worstHook, hook.point.distanceTo(web.userData.mouth[i].point));
      });
    }
  }
  // Fish are normalised to 2.5 game units long: 1e-3 units is far below a screen pixel.
  // 16-bit attributes land near 2e-5 of each accessor's range; 5e-5 leaves room for float rounding.
  if (source) {
    assert.ok(worstVertex < 5e-5, 'vertex error ' + worstVertex);
    assert.ok(worstHook < 1e-3, 'hook point moved ' + worstHook);
  }
  console.log(`fishing assets: ${models} models load` + (source ? `; worst vertex error ${worstVertex.toExponential(2)} of range, worst hook shift ${worstHook.toExponential(2)} units` : ''));
})().catch(error => { console.error(error); process.exit(1); });
