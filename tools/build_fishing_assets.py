#!/usr/bin/env python3
"""Build the web assets of 听潮 · 深蓝之约 from the fishing source repository.

The source game embeds every asset as base64 in one HTML file. Here each asset
becomes its own file, so the page only downloads what the current spot needs.

  * Sky panoramas keep their 8192x4096 size; JPEG quality 95 instead of the
    original near-lossless encoding.
  * Colour textures: JPEG quality 95. Normal and ARM (occlusion, roughness,
    metalness) maps hold data in every channel, so they use quality 97 (98 if
    needed, else the original bytes) with full-resolution chroma (4:4:4) and
    each channel is checked on its own.
  * PNG textures -> WebP quality 95 with lossless alpha, or lossless WebP when
    the lossy one misses the thresholds.
  * GLB geometry: float attributes become 16-bit values with a per-component
    offset and scale (accessor.extras.q / .s, decoded by fish-assets.js back to
    float32); indices become 16-bit where possible. The whole GLB is then gzip
    compressed (.glb.gz) and unpacked by the browser's DecompressionStream.
  * Glove plates: lossless WebP from the arcade-specific art in art/fishing.
  * Audio is copied unchanged.

Every image is compared with its source (PSNR and SSIM on luma) and the run
fails if a result drops below the thresholds, so a later edit cannot silently
lower the picture quality.

Usage: python3 tools/build_fishing_assets.py <ai-passport-fishing repo> [--out site/dist/fishing/assets]
Needs Pillow and numpy.
"""
from __future__ import annotations

import argparse
import gzip
import io
import json
import shutil
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[1]
MIN_PSNR = 40.0
MIN_SSIM = 0.985
MIN_DATA_PSNR = 42.0

SKIES = ["offshore_cloud_sky.jpg", "harbor_sunset_sky.jpg", "offshore_overcast_sky.jpg"]
SURFACES = ["concrete_color.jpg", "concrete_normal.jpg", "concrete_arm.jpg"]
PLATES = {"reel-glove.png": "hands-atlas.webp", "rod-glove.png": "right-grip.webp"}
GLOVE_NOTE = (
    "Motion Arcade: manicure-atlas.png and manicure-grip.png are the original 0.7.5 "
    "photoreal-long-forearms-atlas.png and photoreal-closed-cork-grip-v4.png. "
    "manicure-cover.jpg is a local gameplay capture. Default gloves use reel-glove.png and rod-glove.png. "
    "Generated with OpenAI ImageGen by editing the original grip plates to add navy "
    "fishing gloves and sleeves. The original hands below are upstream credits.\r\n\r\n"
)
AUDIO = ["big_splash.mp3", "drag.mp3", "ocean.mp3", "reel.mp3", "shore_water.mp3", "splash.mp3"]


def luma(a: np.ndarray) -> np.ndarray:
    return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114


def ssim(x: np.ndarray, y: np.ndarray, win: int = 8) -> float:
    h, w = x.shape
    h -= h % win
    w -= w % win
    blocks = lambda z: z[:h, :w].reshape(h // win, win, w // win, win).swapaxes(1, 2).reshape(-1, win * win)
    X, Y = blocks(x), blocks(y)
    mx, my = X.mean(1), Y.mean(1)
    vx, vy = X.var(1, ddof=1), Y.var(1, ddof=1)
    cv = ((X - mx[:, None]) * (Y - my[:, None])).sum(1) / (win * win - 1)
    c1, c2 = 6.5025, 58.5225
    return float((((2 * mx * my + c1) * (2 * cv + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2))).mean())


def compare(ref: Image.Image, out: bytes, label: str, report: list, data_map: bool = False) -> None:
    dec = Image.open(io.BytesIO(out))
    dec.load()
    mode = "RGBA" if "A" in ref.getbands() else "RGB"
    a = np.asarray(ref.convert(mode), dtype=np.float64)
    b = np.asarray(dec.convert(mode), dtype=np.float64)
    if mode == "RGBA":
        alpha_error = float(np.abs(a[..., 3] - b[..., 3]).max())
        if alpha_error > 0:
            raise SystemExit(f"{label}: alpha changed (max {alpha_error})")
        visible = a[..., 3] > 0
        a, b = a[..., :3] * visible[..., None], b[..., :3] * visible[..., None]
    if data_map:
        channels = [float(((a[..., c] - b[..., c]) ** 2).mean()) for c in range(3)]
        psnr = min(99.0 if m == 0 else 10 * np.log10(255 * 255 / m) for m in channels)
        report.append({"asset": label, "psnr_min_channel": round(psnr, 2)})
        if psnr < MIN_DATA_PSNR:
            raise SystemExit(f"{label}: channel PSNR {psnr:.2f} dB below {MIN_DATA_PSNR}")
        return
    mse = float(((a - b) ** 2).mean())
    psnr = 99.0 if mse == 0 else 10 * np.log10(255 * 255 / mse)
    score = ssim(luma(a), luma(b))
    report.append({"asset": label, "psnr": round(psnr, 2), "ssim": round(score, 5)})
    if psnr < MIN_PSNR or score < MIN_SSIM:
        raise SystemExit(f"{label}: PSNR {psnr:.2f} dB / SSIM {score:.5f} below {MIN_PSNR} / {MIN_SSIM}")


def jpeg(img: Image.Image, data_map: bool = False, quality: int = 0) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=quality or (97 if data_map else 95), optimize=True, progressive=True,
                            subsampling=0 if data_map else 2)
    return buf.getvalue()


def webp(img: Image.Image, lossless: bool = False) -> bytes:
    buf = io.BytesIO()
    if lossless:
        img.save(buf, "WEBP", lossless=True, quality=100, method=6, exact=True)
    else:
        img.save(buf, "WEBP", quality=95, alpha_quality=100, method=6, exact=True)
    return buf.getvalue()


def smaller_image(source: bytes, label: str, report: list, kind: str, data_map: bool = False) -> tuple[bytes, str]:
    ref = Image.open(io.BytesIO(source))
    ref.load()
    out = jpeg(ref, data_map) if kind == "jpeg" else webp(ref)
    if len(out) >= len(source):
        report.append({"asset": label, "kept": True})
        return source, ("image/jpeg" if source[:2] == b"\xff\xd8" else "image/" + kind)
    try:
        compare(ref, out, label, report, data_map)
    except SystemExit:
        report[-1]["rejected"] = True
        if kind == "jpeg" and data_map:
            out = jpeg(ref, True, 98)
            try:
                if len(out) < len(source):
                    compare(ref, out, label + " (q98)", report, True)
                    return out, "image/jpeg"
            except SystemExit:
                report[-1]["rejected"] = True
            report.append({"asset": label, "kept": True})
            return source, "image/jpeg"
        if kind != "webp":
            raise
        out = webp(ref, lossless=True)
        if len(out) >= len(source):
            report.append({"asset": label, "kept": True})
            return source, "image/png"
        compare(ref, out, label + " (lossless)", report)
    return out, "image/" + kind


COMPONENTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
NUMPY = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}


def read_accessor(doc: dict, binary: bytes, index: int) -> np.ndarray:
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    size = COMPONENTS[acc["type"]]
    dtype = np.dtype(NUMPY[acc["componentType"]])
    stride = view.get("byteStride") or size * dtype.itemsize
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    rows = np.ndarray((acc["count"], size), dtype=dtype, buffer=binary, offset=start, strides=(stride, dtype.itemsize))
    return rows.copy()


def rewrite_glb(source: bytes, label: str, report: list) -> bytes:
    json_len, json_type = struct.unpack_from("<II", source, 12)
    assert json_type == 0x4E4F534A
    doc = json.loads(source[20:20 + json_len])
    bin_len, bin_type = struct.unpack_from("<II", source, 20 + json_len)
    assert bin_type == 0x004E4942
    binary = source[28 + json_len:28 + json_len + bin_len]

    chunks: list[bytes] = []
    views: list[dict] = []
    offset = 0

    def add_view(data: bytes) -> int:
        nonlocal offset
        pad = (-offset) % 4
        if pad:
            chunks.append(b"\0" * pad)
            offset += pad
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data)})
        chunks.append(data)
        offset += len(data)
        return len(views) - 1

    accessors: list[dict] = []
    remap: dict[int, int] = {}
    worst = 0.0
    for mesh in doc["meshes"]:
        for prim in mesh["primitives"]:
            for name, index in list(prim["attributes"].items()):
                if index in remap:
                    prim["attributes"][name] = remap[index]
                    continue
                acc = dict(doc["accessors"][index])
                values = read_accessor(doc, binary, index)
                if acc["componentType"] == 5126:
                    low = values.min(0).astype(np.float64)
                    span = values.max(0).astype(np.float64) - low
                    span[span == 0] = 1.0
                    quant = np.rint((values - low) / span * 65535).astype("<u2")
                    back = low + quant.astype(np.float64) / 65535 * span
                    worst = max(worst, float((np.abs(back - values) / np.maximum(span, 1e-9)).max()))
                    acc.update(componentType=5123, normalized=False,
                               extras={**acc.get("extras", {}), "q": [float(x) for x in low], "s": [float(x) for x in span]})
                    data = quant.tobytes()
                else:
                    data = values.tobytes()
                acc.pop("byteOffset", None)
                acc["bufferView"] = add_view(data)
                accessors.append(acc)
                remap[index] = prim["attributes"][name] = len(accessors) - 1
            if "indices" in prim:
                index = prim["indices"]
                acc = dict(doc["accessors"][index])
                values = read_accessor(doc, binary, index).reshape(-1)
                if values.max() < 65536:
                    acc["componentType"] = 5123
                    data = values.astype("<u2").tobytes()
                else:
                    data = values.astype("<u4").tobytes()
                acc.pop("byteOffset", None)
                acc["bufferView"] = add_view(data)
                accessors.append(acc)
                prim["indices"] = len(accessors) - 1

    data_images = set()
    for material in doc.get("materials", []):
        for slot in [material.get("normalTexture"), material.get("occlusionTexture"),
                     material.get("pbrMetallicRoughness", {}).get("metallicRoughnessTexture")]:
            if slot:
                texture = doc["textures"][slot["index"]]
                data_images.add(texture.get("source", texture.get("extensions", {}).get("EXT_texture_webp", {}).get("source")))
    for i, image in enumerate(doc.get("images", [])):
        view = doc["bufferViews"][image["bufferView"]]
        start = view.get("byteOffset", 0)
        data = binary[start:start + view["byteLength"]]
        kind = "jpeg" if image["mimeType"] == "image/jpeg" else "webp"
        data, mime = smaller_image(data, f"{label}#image{i}", report, kind, i in data_images)
        image["mimeType"] = mime
        image["bufferView"] = add_view(data)

    doc["accessors"] = accessors
    doc["bufferViews"] = views
    doc["buffers"] = [{"byteLength": offset}]
    doc.setdefault("asset", {})["generator"] = "tideline-bay-run tools/build_fishing_assets.py"
    report.append({"asset": label, "geometry_max_relative_error": worst})

    body = b"".join(chunks)
    body += b"\0" * ((-len(body)) % 4)
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * ((-len(text)) % 4)
    total = 12 + 8 + len(text) + 8 + len(body)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(text), 0x4E4F534A) + text
            + struct.pack("<II", len(body), 0x004E4942) + body)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="ai-passport-fishing repository")
    parser.add_argument("--out", type=Path, default=ROOT / "site/dist/fishing/assets")
    args = parser.parse_args()
    src = args.source / "assets"
    out = args.out
    report: list = []
    sizes = {"before": 0, "after": 0}

    def write(path: Path, data: bytes, original: int) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        sizes["before"] += original
        sizes["after"] += len(data)
        print(f"{path.relative_to(out)}: {original / 1048576:.2f} MB -> {len(data) / 1048576:.2f} MB", flush=True)

    for name in SKIES:
        data = (src / "images/fishing" / name).read_bytes()
        small, _ = smaller_image(data, name, report, "jpeg")
        write(out / "sky" / name, small, len(data))
    for name in SURFACES:
        data = (src / "images/fishing/surfaces" / name).read_bytes()
        small, _ = smaller_image(data, name, report, "jpeg", name != "concrete_color.jpg")
        write(out / "surfaces" / name, small, len(data))
    for name, target in [('photoreal-long-forearms-atlas.png', 'manicure-atlas.png'),
                         ('photoreal-closed-cork-grip-v4.png', 'manicure-grip.png')]:
        data = (src / "images/fishing" / name).read_bytes()
        write(out / "hands" / target, data, len(data))
    for name, target in PLATES.items():
        data = (ROOT / "art/fishing" / name).read_bytes()
        ref = Image.open(io.BytesIO(data))
        small = webp(ref, lossless=True)
        compare(ref, small, name, report)
        write(out / "hands" / target, small, len(data))
    for kind in ["fish", "coast", "props"]:
        for path in sorted((src / "models" / kind).glob("*.glb")):
            data = path.read_bytes()
            glb = rewrite_glb(data, f"{kind}/{path.name}", report)
            write(out / "models" / kind / (path.name + ".gz"), gzip.compress(glb, 9, mtime=0), len(data))
    for name in AUDIO:
        data = (src / "audio/fishing" / name).read_bytes()
        write(out / "audio" / name, data, len(data))
    for notice in ["audio/fishing/sources.json", "models/fish/SOURCES.txt", "models/fish/sources.json",
                   "models/coast/SOURCES.txt", "models/props/sources.json", "images/fishing/SOURCES.txt"]:
        if (src / notice).exists():
            target = out / "licenses" / notice.replace("/", "-")
            target.parent.mkdir(parents=True, exist_ok=True)
            if notice == "images/fishing/SOURCES.txt":
                target.write_bytes(GLOVE_NOTE.encode() + (src / notice).read_bytes())
            else:
                shutil.copyfile(src / notice, target)
    (out / "quality.json").write_text(json.dumps({"min_psnr": MIN_PSNR, "min_ssim": MIN_SSIM,
                                                  "min_data_map_channel_psnr": MIN_DATA_PSNR, "checks": report},
                                                 ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"total {sizes['before'] / 1048576:.1f} MB -> {sizes['after'] / 1048576:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
