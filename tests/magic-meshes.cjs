// Verify the unpacked vertex buffers against the original Blender exports.
const assert = require("node:assert/strict");
const {createHash} = require("node:crypto");
const {test} = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

test("Academy meshes retain every exported attribute and triangle", async () => {
  const ctx = vm.createContext({Blob, Response, DecompressionStream, atob});
  vm.runInContext("window = globalThis", ctx);
  const read = name => fs.readFileSync(path.join(__dirname, "../site/dist/magic", name + ".js"), "utf8");
  const models = new Map();
  vm.runInContext(read("meshes"), ctx);
  for (const name of ["familiars", "scholars", "instruments", "morrow"]) {
    const source = read(name);
    assert(Buffer.byteLength(source) < 8 * 1024 * 1024);
    const [, key] = source.match(/AcademyMeshes\.add\("(\w+)"/);
    const [, hash] = source.match(/Mesh SHA-256 ([a-f0-9]{64})/);
    models.set(key, hash);
    vm.runInContext(source, ctx);
  }
  await ctx.AcademyMeshes.ready();
  assert.equal(models.size, 4);
  for (const [key, hash] of models) {
    assert.equal(createHash("sha256").update(ctx[key].at(-1)).digest("hex"), hash, key);
  }
});
