"""Build a reviewed, self-contained Motion game from one community folder."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from html.parser import HTMLParser
from pathlib import Path

KIT = Path(__file__).resolve().parent
ROOT = KIT.parent
DIST = ROOT / "site/dist"
OUT = ROOT / "release"
SDK = [DIST / x for x in ("motion/theme-sync.js", "motion/runtime.js", "motion/zero.js",
       "motion/pad-access.js", "badminton/pad.js", "drive-tuning.js",
       "motion/lessons/grip.webp", "motion/lessons/left.webp", "motion/lessons/right.webp")] + [KIT / "tilt.js"]
SLUG = r"[a-z0-9][a-z0-9-]{1,47}"
ALLOWED = set("html css js mjs json jpg jpeg png webp woff2 mp3 ogg wav glb bin mp4".split())
LIMIT = 1024 * 1024


def need(ok, problem):
    if not ok:
        raise ValueError(problem)


def safe(name):
    return all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", bit) and ".." not in bit
               for bit in name.split("/"))


def localized(value):
    return isinstance(value, dict) and all(isinstance(value.get(k), str) and value[k].strip()
                                           for k in ("zh", "en"))


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        need(tag not in ("iframe", "base", "object", "embed", "form"), "Unsupported tag: " + tag)
        for k, v in attrs:
            if k in ("href", "src", "poster") and v and not v.startswith("#"):
                self.links.append(v.split("?")[0].split("#")[0])


def metadata(manifest, slug):
    need(type(manifest["schemaVersion"]) is int and manifest["schemaVersion"] == 1 and manifest["id"] == slug, "schemaVersion or id mismatch")
    need(re.fullmatch(r"(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*)){2}", manifest["version"]), "Use x.y.z")
    need(manifest["entry"] == "index.html", "Entry must be index.html")
    for key in ("title", "description", "badge", "cta"):
        need(localized(manifest[key]), key + " needs zh and en")
    need(manifest["orientation"] in ("auto", "portrait", "landscape"), "orientation")
    need(manifest["theme"] in ("adaptive", "light", "dark"), "theme")
    pads = manifest["pads"]
    need(all(type(pads[k]) is int for k in ("min", "max")) and
         0 <= pads["min"] <= pads["max"] <= 4 and pads["max"] > 0, "pads range")
    need(pads["grip"] in ("landscape", "upright", "rod") and type(pads["dualAxis"]) is bool, "grip")
    caps = manifest["capabilities"]
    need(isinstance(caps, list) and "ble-pad" in caps and set(caps) <= {"ble-pad", "audio", "webgl"}, "capabilities")


def credit(record):
    dev = record["developer"]
    for text in (dev["name"], record["rights"], record["changes"], record["hardware"]["notes"]):
        need(isinstance(text, str) and text.strip(), "Fill in developer, rights, changes and test notes")
    need(localized(record["tutorial"]), "Add tutorial steps in both languages")
    profiles = dev["profiles"]
    need(profiles.get("cn") or profiles.get("us"), "Provide at least one public profile")
    for key, suffix in (("cn", "cn"), ("us", "com")):
        link = profiles[key]
        domain = "https://ai-passport.folotoy." + suffix
        need(link == "" or re.fullmatch(re.escape(domain) +
             r"/(?:(?:en|zh)/)?creators/\?id=[1-9][0-9]*", link), "Invalid public profile: " + key)
    need(record["hardware"]["result"] in ("not-tested", "pass", "fail"), "hardware result")


def files(source, slug):
    need(not source.is_symlink() and source.is_dir(), "Invalid source")
    payload = {}
    used = set()
    total = 0
    for p in sorted(source.rglob("*")):
        name = p.relative_to(source).as_posix()
        need(not p.is_symlink() and safe(name) and name.split("/")[0].lower() != "sdk", name)
        need(name.lower() not in used, "Duplicate ignoring case: " + name)
        used.add(name.lower())
        if p.is_dir():
            continue
        need(p.is_file() and p.suffix[1:] in ALLOWED, "Unsupported file: " + name)
        total += p.stat().st_size
        need(0 < p.stat().st_size <= 16*LIMIT and total <= 64*LIMIT, "Size limit: " + name)
        payload[name] = p.read_bytes()
    for lib in SDK:
        payload["sdk/" + lib.name] = lib.read_bytes()
    manifest = json.loads(payload["manifest.json"])
    metadata(manifest, slug)
    cover = manifest["cover"]
    need(cover in payload and cover.endswith((".jpg", ".png", ".webp")), "Missing cover")
    need(payload[cover].startswith((b"\xff\xd8\xff", b"\x89PNG", b"RIFF")), "Invalid cover")
    links = Links()
    links.feed(payload["index.html"].decode())
    for name in links.links:
        need(safe(name) and name in payload, "Missing or external resource: " + name)
    for lib in ("runtime.js", "zero.js", "pad-access.js", "pad.js"):
        need("sdk/" + lib in links.links, "Missing SDK: " + lib)
    for name, data in payload.items():
        if name.endswith((".html", ".js", ".mjs", ".css")) and not name.startswith("sdk/"):
            need(not re.search(r"https?://|\b(?:fetch|eval|WebSocket|XMLHttpRequest|sendBeacon)\s*\(|navigator\.bluetooth",
                               data.decode()), "External or direct API in " + name)
    return manifest, payload


def create(slug):
    path = ROOT / "community" / slug
    need(not path.parent.is_symlink() and not path.exists() and not path.is_symlink(), "Already exists or linked")
    shutil.copytree(KIT / "template", path)
    p = path / "game/manifest.json"
    p.write_text(p.read_text().replace('"beacon-pilot"', json.dumps(slug)))
    print(path.relative_to(ROOT))


def archive(payload, out):
    with zipfile.ZipFile(out, "w") as z:
        for name, data in sorted(payload.items()):
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, data)
    need(out.stat().st_size <= 30*LIMIT, "ZIP exceeds 30 MiB")
    with zipfile.ZipFile(out) as z:
        need(z.testzip() is None and all(z.read(k) == v for k, v in payload.items()), "ZIP verification failed")
    return hashlib.sha256(out.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["new", "build", "check", "submit"])
    parser.add_argument("slug", help="Game id or 'demo' for the built-in example")
    args = parser.parse_args()
    demo = args.slug == "demo"
    slug = "beacon-pilot" if demo else args.slug
    need(re.fullmatch(SLUG, slug) and slug not in ("race", "magic", "fishing", "badminton", "motion"), "Invalid or reserved id")
    need(demo or slug != "beacon-pilot", "Reserved demo id")
    if args.action == "new":
        need(not demo, "Choose your own id")
        return create(slug)
    path = KIT / "template" if demo else ROOT / "community" / slug
    need(not path.is_symlink() and not path.parent.is_symlink(), "Linked project")
    manifest, payload = files(path / "game", slug)
    scenarios = path / "cases.json"
    need(not scenarios.is_symlink(), "Linked tests")
    cases = json.loads(scenarios.read_text())
    need(isinstance(cases["turns"], list) and 1 <= len(cases["turns"]) <= 100 and
         all(t in ("left", "right") for t in cases["turns"]) and
         len(cases["scores"]) == len(cases["turns"]) and
         all(type(n) is int and n >= 0 for n in cases["scores"]), "Invalid cases.json")
    if args.action == "submit":
        need(not demo, "Do not submit the example")
        record = path / "submission.json"
        need(not record.is_symlink(), "Linked metadata")
        credit(json.loads(record.read_text()))
        need(manifest["title"] != json.loads((KIT / "template/game/manifest.json").read_text())["title"], "Replace template title")
        for name in ("index.html", "cover.jpg", "round.js"):
            need(payload.get(name) != (KIT / "template/game" / name).read_bytes(), "Replace example " + name)
    need(not OUT.is_symlink(), "Invalid release folder")
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        out = Path(tmp) / (slug + "-" + manifest["version"] + ".zip")
        digest = archive(payload, out)
        if args.action in ("check", "submit"):
            subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "kit/tests"], cwd=ROOT, check=True)
            root = Path(tmp) / "play"
            with zipfile.ZipFile(out) as z:
                z.extractall(root)
            for name in payload:
                if name.endswith((".js", ".mjs")):
                    subprocess.run(["node", "--check", root / name], check=True)
            subprocess.run(["node", "--test", "tests/motion-zero.cjs", "kit/tests/round.cjs"], cwd=ROOT, check=True)
            subprocess.run(["node", KIT / "tests/browser.cjs", root, scenarios], cwd=ROOT, check=True)
        out.replace(OUT / out.name)
    print(f"{digest}  release/{out.name}")
    if args.action == "submit":
        print("Local checks only. Open a PR for review. No upload or publication.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as err:
        sys.exit("Motion check failed: " + str(err))
