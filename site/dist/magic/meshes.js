// Inverse of tools/magic_mesh.py. Each buffer expands to the exact artist export.
(() => {
  "use strict";
  const pending = [];
  function restore(source, key, header) {
    const bytes = new Uint8Array(source.length);
    let start = 0;
    function block(count, widths) {
      const stride = widths.split("").reduce((n, w) => n + Number(w), 0);
      const end = start + count * stride;
      if (end > bytes.length) throw new Error("Truncated mesh " + key);
      let src = start, col = start;
      for (const w of widths) {
        const wide = w === "2";
        let previous = 0;
        for (let i = 0, at = col; i < count; i++, at += stride) {
          const u = source[src + i] + (wide ? source[src + count + i] << 8 : 0);
          previous = (previous + ((u >>> 1) ^ -(u & 1))) & 65535;
          bytes[at] = previous;
          if (wide) bytes[at + 1] = previous >>> 8;
        }
        src += wide ? count * 2 : count;
        col += wide ? 2 : 1;
      }
      start = end;
    }
    if (key === "AcademyOwl") {
      for (const [, , count, indices] of header[2]) {
        block(count, "22222");
        block(indices, "2");
      }
    } else {
      for (const parts of Object.values(header[0])) {
        for (const part of parts) {
          block(part.verts, "222111111111");
          block(part.indices, "2");
          for (const count of Object.values(part.morphs || {})) block(count, "2222");
          if (part.comb) block(part.verts, "22111");
        }
      }
    }
    if (start !== bytes.length) throw new Error("Unexpected mesh size " + key);
    return bytes;
  }

  async function unpack(key, header, size, encoded) {
    const binary = atob(encoded);
    const zipped = new Uint8Array(binary.length);
    for (let i = 0; i < zipped.length; i++) zipped[i] = binary.charCodeAt(i);
    const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream("deflate"));
    const data = await new Response(stream).arrayBuffer();
    if (data.byteLength !== size) throw new Error("Invalid packed data for " + key);
    window[key] = [...header, restore(new Uint8Array(data), key, header)];
  }

  window.AcademyMeshes = {
    add(...args) { pending.push(unpack(...args)); },
    ready() { return Promise.all(pending); }
  };
})();
