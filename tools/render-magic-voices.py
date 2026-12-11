"""Render missing Academy clips with the configured Volcengine CLI."""
import json
import subprocess
import tempfile
from pathlib import Path


def main():
    tools_dir = Path(__file__).resolve().parent
    script = json.loads((tools_dir / "magic-voices.json").read_text(encoding="utf-8"))
    audio_dir = tools_dir.parent / "site/dist/magic/voices"
    cli = Path.home() / ".local/bin/volc-tts"
    for locale, text_index in (("zh", 1), ("en-GB", 2)):
        target = audio_dir / locale
        target.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target) as temporary:
            text_file = Path(temporary) / "line.txt"
            clip = Path(temporary) / "line.mp3"
            for cue, line in script["lines"].items():
                destination = target / (cue + ".mp3")
                if destination.is_file() and destination.stat().st_size:
                    continue
                text_file.write_text(line[text_index], encoding="utf-8")
                speaker = script["voices"][locale][line[0]]
                subprocess.run([cli, "--file", text_file, "--speaker", speaker, "-o", clip], check=True, stdout=subprocess.DEVNULL)
                clip.replace(destination)
                destination.chmod(0o644)
                print(locale, cue, flush=True)


if __name__ == "__main__":
    main()
