#!/usr/bin/env python3
"""Rebuild the standalone Academy update from the reviewed official v2 runtime."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import subprocess
import hashlib
import json
from pathlib import Path
import re
import shutil
import zipfile

DIST = Path(__file__).resolve().parents[1] / "site/dist"
SOURCE = DIST / "magic"
# Hash of the previous official magic.zip. Only its shared runtime is reused.
RUNTIME_SHA = "1a281e9be21c529c11d46810f504c83a91811680aca5c78ba1db8b98f7476e20"
VERSION = "2.3.0"
# Match the three original hall cues, then the two practice shots at 8.6 and 12.8.
LESSON = [
    [2.6, "竖握魔杖", "Hold upright"],
    [3, "按住上键向右扫", "Hold top · sweep right"],
    [3, "向上挑，松开", "Flick up · release"],
    [4.2, "流星击", "Starbolt"],
    [4.4, "星盾术", "Starshield"],
]


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2).encode()


def as_url(mime, data):
    return f"data:{mime};base64," + base64.b64encode(data).decode("ascii")


def voice(path):
    # Keep each spoken cue independently addressable. Only the game package
    # needs the compact mono stream. The source recordings stay untouched.
    return subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-map_metadata", "-1",
        "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "40k",
        "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", "pipe:1"
    ])


def entry(runtime):
    # The host gives the frame an opaque origin. Its own public assets use
    # CORP same-origin, so keep the page self-contained, including WebGL maps.
    html = (SOURCE / "index.html").read_text()
    # Do not ship the optional desktop GLB import tool in the store version.
    html = re.sub(r"<!-- standalone-fitting -->.*?<!-- /standalone-fitting -->", "", html, flags=re.S)
    for name in ("gltf-loader.min.js", "fitting.js", "../motion/pad-setup.js"):
        html = html.replace(f'<script src="{name}"></script>', "")
    html = html.replace('href="../motion/"', 'href="#"')
    html = html.replace("<head>", '<head>\n<script src="assets/passport-v2-adapter.js"></script>')
    html = html.replace("../badminton/assets/three.min.js", "assets/three.min.js")
    html = html.replace("../motion/", "motion/")

    def read(name):
        if name == "motion/film.js":
            return (DIST / name).read_text()
        if name.startswith(("assets/", "motion/")):
            return runtime[name].decode("utf-8")
        return (SOURCE / name).read_text()

    def style(match):
        text = read(match[1]).replace('url("westmere.webp")', 'var(--academy-lake)')
        if match[1] == "motion/lessons.css":
            text = text.replace("aspect-ratio:1000/690", "aspect-ratio:16/9")
        return "<style>" + text + "</style>"

    def script(match):
        text = read(match[1])
        if match[1] == "assets/passport-v2-adapter.js":
            # Pilot can highlight and press via the bridge before user activation.
            # An opaque iframe cannot request keyboard focus from the parent then.
            target = "spot.node.focus({ preventScroll: true });"
            if text.count(target) != 1:
                raise ValueError("Unexpected pilot focus behavior")
            text = text.replace(target, "if (document.hasFocus() || navigator.userActivation?.isActive) " + target)
            # MotionRuntime subscribes to the SDK itself. The older adapter also
            # replays onExit as a request, causing a synchronous exit loop on v2.
            loop = re.compile(r'^    if \(typeof api\.onExit === "function"\) \{\n.*?^    \}\n', re.M | re.S)
            text, count = loop.subn("", text)
            if count != 1:
                raise ValueError("Unexpected host exit handler")
        if match[1] == "motion/lessons.js":
            steps = json.dumps(LESSON, ensure_ascii=False, separators=(",", ":"))
            text, count = re.subn(r"(?m)^    magic: \[\[.*\]\]$", "    magic: " + steps, text)
            if count != 1:
                raise ValueError("Cannot find the Academy lesson timeline")
        if match[1] in ("audio-tts.js", "duel-audio.js"):
            text = re.sub(r'(voice\.src = )("voices/"[^;]+);', r'\1AcademyMedia[\2];', text)
            text = text.replace('music.src = "moonlit-dais.mp3";', 'music.src = AcademyMedia["moonlit-dais.mp3"];')
        if match[1] in ("actors.js", "observatory.js", "courier.js"):
            text = re.sub(r"\.load\('(\w+\.webp)'\)", r".load(AcademyMedia['\1'])", text)
        return "<script>" + re.sub(r"</script", r"<\/script", text, flags=re.I) + "</script>"

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, html)
    html = html.replace('<script src="assets/three.min.js">', '<!--media--><script src="assets/three.min.js">')
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    media = {p.name: as_url("image/webp", p.read_bytes()) for p in sorted(SOURCE.glob("*.webp"))}
    media["moonlit-dais.mp3"] = as_url("audio/mpeg", (SOURCE / "moonlit-dais.mp3").read_bytes())
    tracks = sorted((SOURCE / "voices").rglob("*.mp3"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        for path, data in zip(tracks, pool.map(voice, tracks)):
            media[path.relative_to(SOURCE).as_posix()] = as_url("audio/mpeg", data)
    preload = ("<script>window.AcademyMedia=" + json.dumps(media, separators=(",", ":")) +
               ';document.documentElement.style.setProperty("--academy-lake","url("+AcademyMedia["westmere.webp"]+")");</script>')
    if html.count("<!--media-->") != 1:
        raise ValueError("Cannot find the Academy bootstrap")
    if '<script src=' in html or '<link rel="stylesheet"' in html or 'type="file"' in html:
        raise ValueError("Unexpected external script, stylesheet or file picker")
    return html.replace("<!--media-->", preload).encode()


def pack(base, out):
    if hashlib.sha256(base.read_bytes()).hexdigest() != RUNTIME_SHA:
        raise ValueError("Expected the reviewed official magic.zip v2.2.2")
    if out.resolve() == base.resolve().parent:
        raise ValueError("Use a separate output directory")
    with zipfile.ZipFile(base) as z:
        runtime = {k: z.read(k) for k in z.namelist() if k.startswith(("assets/", "motion/"))}
        manifest = json.loads(z.read("manifest.json"))
    cover = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(SOURCE / "cover.png"),
        "-compression_level", "6", "-quality", "91", "-c:v", "libwebp", "-f", "webp", "pipe:1"
    ])
    if len(cover) > 300 << 10:
        raise ValueError("Cover exceeds 300 KiB")
    files = {"cover.webp": cover}
    manifest.update(version=VERSION, description={
        "zh-CN": "拆开入学信，挑选魔杖、学会五行咒语，或直接挑战电脑。两支魔杖还能同屏对决。",
        "en": "Open your letter, choose a wand and learn five spells, or go straight to a duel. Two wands let you play head to head.",
    }, howto={
        "zh-CN": ["拆信后选「学习魔法」或「直接决斗」", "竖握魔杖，按住上键画一笔，松开施法", "也可用鼠标或手指画咒。赛后可同屏对战或接入第二只手柄"],
        "en": ["Open the letter to learn magic or go straight to a duel", "Hold your wand upright, hold the top key, draw a stroke and release", "Draw with a mouse or finger, then play together on one screen or connect a second controller."],
    })
    files["manifest.json"] = encode(manifest)
    for lang in manifest["locales"]:
        ui = {k: manifest[k][lang] for k in ("title", "description", "hint")}
        files[f"locales/{lang}.json"] = encode({"_meta": {"title": ui["title"]}, "ui": ui})

    files["index.html"] = entry(runtime)
    files["fonts/OFL.txt"] = (DIST / "fonts/OFL.txt").read_bytes()
    files["assets/THREE-LICENSE.txt"] = (DIST / "badminton/assets/THREE-LICENSE.txt").read_bytes()
    print("Entry", len(files["index.html"]), "bytes")
    if max(map(len, files.values())) > 16 << 20 or sum(map(len, files.values())) > 60 << 20:
        raise ValueError("Motion asset size limit exceeded")
    out.mkdir(parents=True, exist_ok=True)
    package = out / "magic.zip"
    with zipfile.ZipFile(package, "w") as z:
        for name, data in sorted(files.items()):
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            z.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    if package.stat().st_size > 30 << 20:
        raise ValueError("Motion package too large")
    with zipfile.ZipFile(package) as z:
        if z.testzip() or any(z.read(k) != v for k, v in files.items()):
            raise ValueError("ZIP verification failed")
    media = out / "media"
    media.mkdir(exist_ok=True)
    for name in ("magic-trailer.mp4", "magic-lesson-zh.mp4", "magic-lesson-en.mp4"):
        film = DIST.parents[1] / "art/magic" / name
        if not 0 < film.stat().st_size <= 48 << 20:
            raise ValueError(f"Incorrect media size for {name}")
        shutil.copyfile(film, media / name)
    print(f"magic {VERSION} · {len(files)} files · {package.stat().st_size} bytes")
    print(hashlib.sha256(package.read_bytes()).hexdigest(), package)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path, help="official magic.zip 2.2.2")
    parser.add_argument("out", type=Path, help="dedicated output directory")
    args = parser.parse_args()
    pack(args.base, args.out)
