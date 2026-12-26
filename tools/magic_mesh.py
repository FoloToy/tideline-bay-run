#!/usr/bin/env python3
"""Losslessly pack the Blender Academy exports for streaming in a browser."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import zlib


def sections(key, header):
    if key == "AcademyOwl":
        for _, _, n, indices in header[2]:
            yield n, "22222"
            yield indices, "2"
        return
    for parts in header[0].values():
        for part in parts:
            yield part["verts"], "222111111111"
            yield part["indices"], "2"
            for count in part.get("morphs", {}).values():
                yield count, "2222"
            if part.get("comb"):
                yield part["verts"], "22111"


def predict(data, layout):
    """Store successive deltas, zigzag encoded and separated by byte plane."""
    start, out = 0, bytearray()
    for n, widths in layout:
        stride = sum(map(int, widths))
        column = start
        for width in map(int, widths):
            lo = data[column:column+n*stride:stride]
            if width == 2:
                hi = data[column+1:column+1+n*stride:stride]
                values = (a | b << 8 for a, b in zip(lo, hi))
            else:
                values = lo
            last = 0
            low, high = bytearray(n), bytearray(n)
            mask = (1 << (8 * width)) - 1
            for i, v in enumerate(values):
                delta = (v - last) & mask
                last = v
                u = (delta << 1) & mask
                if delta > mask // 2:
                    u ^= mask
                low[i] = u & 255
                if width == 2:
                    high[i] = u >> 8
            out.extend(low)
            if width == 2:
                out.extend(high)
            column += width
        start += stride * n
    if start != len(data) or len(out) != start:
        raise ValueError("Blender layout and vertex buffer disagree")
    return out


def pack(path, dest):
    credits, assignment = path.read_text().split("window.", 1)
    key, body = assignment.split("=", 1)
    *header, payload = json.loads(body.rstrip().rstrip(";"))
    data = base64.b64decode(payload, validate=True)
    packed = zlib.compress(predict(data, sections(key, header)), 9)
    digest = hashlib.sha256(data).hexdigest()
    args = json.dumps([key, header, len(data), base64.b64encode(packed).decode("ascii")],
                      separators=(",", ":"))
    output = dest / path.name
    if output.resolve() == path.resolve():
        raise ValueError("Keep Blender exports and compiled game assets separate")
    output.write_text(f"{credits}// Mesh SHA-256 {digest}\nAcademyMeshes.add({args[1:-1]});\n")
    print(path.name, len(data), len(packed), output.stat().st_size, digest)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("destination", type=Path)
    args = cli.parse_args()
    args.destination.mkdir(exist_ok=True, parents=True)
    for asset in ("scholars", "familiars", "instruments", "morrow"):
        pack(args.source / (asset + ".js"), args.destination)
