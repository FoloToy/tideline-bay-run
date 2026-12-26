"""Create a portable version of the academy for local play. Python 3.9+."""
import argparse
import base64
import json
import re
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site" / "dist"
GAME = SITE / "magic"


def embed(path, kind):
    return f"data:{kind};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def standalone():
    resources = {p.relative_to(GAME).as_posix(): embed(p, "audio/mpeg")
                 for p in sorted(GAME.rglob("*.mp3"))}
    for name in ("magic.mp4", "magic-en.mp4"):
        resources[name] = embed(SITE / "motion" / "hands" / name, "video/mp4")
    lake = embed(GAME / "westmere.webp", "image/webp")
    plumage = embed(GAME / "plumage.webp", "image/webp")
    skin = embed(GAME / "elara.webp", "image/webp")
    corin = embed(GAME / "corin.webp", "image/webp")
    css_resources = set()

    def css(match):
        file = GAME / match[1]
        text = file.read_text(encoding="utf-8")
        if 'url("westmere.webp")' in text:
            css_resources.add("lake")
            text = text.replace('url("westmere.webp")', 'var(--offline-lake)')
        return "<style>" + text + "</style>"

    def script(match):
        file = GAME / match[1]
        text = file.read_text(encoding="utf-8")
        if file.name in ("audio-tts.js", "duel-audio.js"):
            text = re.sub(r'(voice\.src = )("voices/"[^;]+);', r'\1AcademyMedia[\2];', text)
            text = text.replace('music.src = "moonlit-dais.mp3";', 'music.src = AcademyMedia["moonlit-dais.mp3"];')
        if file.name == "lessons.js":
            text = text.replace('new URL(id+(isEn?"-en":"")+".mp4",films).href',
                                'AcademyMedia[id+(isEn?"-en":"")+".mp4"]')
        if file.name == "courier.js":
            text = text.replace("load('plumage.webp')", "load(window.AcademyPlumage)")
        if file.name == "actors.js":
            text = text.replace("load('elara.webp')", "load(window.AcademySkin)")
            text = text.replace("load('corin.webp')", "load(window.AcademyCorin)")
        if file.name == "observatory.js":
            text = text.replace("load('westmere.webp')", "load(window.AcademyLake)")
        # Keep the site's language preference and allow the toggle to work offline.
        if file.name == "i18n.js":
            text = text.replace('location.hostname.endsWith(".cn") ? "zh" : "en"', '"zh"')
        return "<script>" + re.sub(r"</script", r"<\/script", text, flags=re.I) + "</script>"

    html = (GAME / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
    html = re.sub(r'<script src="([^"]+)"></script>', script, html)
    assert "lake" in css_resources
    files = ("<script>window.AcademyMedia=" + json.dumps(resources, separators=(",", ":"))
             + ";window.AcademyPlumage=" + json.dumps(plumage)
             + ";window.AcademyCorin=" + json.dumps(corin)
             + ";window.AcademySkin=" + json.dumps(skin) + ";window.AcademyLake=" + json.dumps(lake)
             + ';document.documentElement.style.setProperty("--offline-lake","url("+AcademyLake+")");</script>')
    license_text = "\n".join(file.read_text(encoding="utf-8") for file in (
        SITE / "badminton/assets/THREE-LICENSE.txt", SITE / "fonts/OFL.txt"))
    return html.replace("</head>", files + "<!-- " + license_text + " -->\n</head>")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    args.output.write_text(standalone(), encoding="utf-8")
