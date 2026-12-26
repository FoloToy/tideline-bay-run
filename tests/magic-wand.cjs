const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../site/dist/magic/elements.js");
require("../site/dist/magic/spells.js");
const { chooseWand, wandLook, readWand, trialPlan, DESIGNS } = MagicCatalog;
const serial = i => "Passport-" + i.toString(16).toUpperCase().padStart(4, "0");

test("all twelve models can bond, including for pupils who skip the lessons", () => {
  assert.equal(DESIGNS.length, 12);
  for (const lang of ["zh","en"]) assert.equal(new Set(DESIGNS.map(d => d.name[lang])).size, 12);
  const count = new Map(DESIGNS.map(d => [d.id, 0]));
  const leadPairs = new Set();
  for (let i = 0; i < 4096; i++) {
    const wand = chooseWand({}, serial(i));
    const { winner, wands } = trialPlan(wand);
    count.set(wand.design.id, count.get(wand.design.id) + 1);
    assert.equal(winner, 2);
    leadPairs.add(wands.slice(0,2).map(w=>w.design.id).join("/"));
    assert.equal(wands[winner], wand);
    for (const key of ["design", "wood", "core"]) {
      assert.equal(new Set(wands.map(w => w[key])).size, 3);
    }
    for (const w of wands) assert.equal(readWand(wandLook(w)).design.id, w.design.id);
  }
  assert.equal(count.size, 12);
  for (const [id, n] of count) assert(n > 25 && n < 750, id + " / " + n);
  assert(leadPairs.size > 70);
});

test("the same gesture can bond to different wands, independent of seat, refresh and language", () => {
  for (const best of Object.keys(MagicCatalog.CORES)) {
    const models = new Set();
    for (let i = 0; i < 96; i++) {
      const profile = { best, duration: 820, accuracy: .69, size: 25 };
      const wand = chooseWand(profile, serial(i));
      assert.equal(wand.coreId, best);
      assert.deepEqual(trialPlan(wand), trialPlan(chooseWand(profile, serial(i))));
      assert.equal(readWand(JSON.parse(JSON.stringify(wandLook(wand)))).design.id, wand.design.id);
      models.add(wand.design.id);
    }
    assert(models.size >= 6);
  }
});

test("preserve legacy seeds, materials, stats and the three-field room contract", () => {
  const profile = { best: "protego", duration: 960, size: 28, accuracy: .6 };
  const old = chooseWand(profile, serial(0x71AB), 32);
  assert.equal(old.seed, 32);
  assert.equal(old.wood.id,"yew");
  assert.equal(old.coreId,"protego");
  assert.deepEqual(old.stats,{power:93, precision:83, affinity:72});
  assert.deepEqual(wandLook(old),{form:old.style.id, wood:"yew", core:"protego"});
  assert.deepEqual(trialPlan(old),trialPlan(chooseWand(profile,serial(0x71AB),32)));
  assert.notEqual(old.seal,chooseWand(profile,serial(0x71AC),32).seal);
});

test("each catalogue wand has a different 3D silhouette and a bounded cost in the duel", () => {
  globalThis.THREE = require("../site/dist/badminton/assets/three.min.js");
  require("../site/dist/magic/wand-model.js");
  const outlines = new Set();
  for (const design of DESIGNS) {
    const model = MagicWandModel.build(MagicCatalog.specimen(design));
    const bounds = new THREE.Box3().setFromObject(model);
    assert.equal(model.userData.design, design.id);
    assert(bounds.min.x < -1 && bounds.max.x >= 1.15);
    assert(bounds.max.y - bounds.min.y > .45);
    assert(model.children.length <= 9, design.id);
    const verts = model.children.filter(m => m.isMesh).flatMap(m => Array.from(m.geometry.attributes.position.array));
    assert(verts.every(Number.isFinite));
    outlines.add(require("node:crypto").createHash("sha256").update(new Uint8Array(Float32Array.from(verts).buffer)).digest("hex"));
  }
  assert.equal(outlines.size, 12);
});

test("new-player draws include all woods, cores and silhouettes and keep the same three on reload", () => {
  const looks = new Set(), specs = new Set(), models = new Set();
  for (let n=0; n<24000; n++) {
    const id = "R2-" + n.toString(16).toUpperCase().padStart(12, "0");
    const wand = chooseWand({}, id);
    const list = seed => trialPlan(chooseWand({}, seed)).wands.map(wandLook);
    assert.equal(wand.seal, chooseWand({}, id).seal);
    const draws = list(id);
    assert.deepEqual(draws, list(id));
    assert.equal(new Set(draws.map(w=>readWand(w).design.id)).size,3);
    looks.add(JSON.stringify(wandLook(wand)));
    models.add(wand.design.id);
    specs.add(wand.spec.zh);
  }
  assert.equal(models.size, DESIGNS.length);
  assert.equal(looks.size, MagicCatalog.WAND_STYLES.length * MagicCatalog.WOODS.length * Object.keys(MagicCatalog.CORES).length);
  assert.equal(specs.size, 12);
});
