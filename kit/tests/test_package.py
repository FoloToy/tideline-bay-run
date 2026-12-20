import json
import tempfile
import shutil
import sys
import unittest
import zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import motion


class PackageTests(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.source = Path(d.name) / "source"
        shutil.copytree(motion.KIT / "template/game", self.source)
        self.read = lambda: motion.files(self.source, "beacon-pilot")

    def test_repeatable_root_and_assets(self):
        a, b = (self.source.parent / name for name in ("one.zip", "two.zip"))
        _, data = self.read()
        self.assertEqual(motion.archive(data, a), motion.archive(data, b))
        with zipfile.ZipFile(a) as z:
            for name in ("manifest.json", "index.html", "sdk/pad.js", "sdk/tilt.js", "sdk/left.webp"):
                self.assertIn(name, z.namelist())
            self.assertNotIn("submission.json", z.namelist())

    def test_reject_traversal_link_and_shadow_sdk(self):
        for name in ("../secret", "/tmp/a", "a\\b", "x/../y", ".env", "a//b"):
            self.assertFalse(motion.safe(name))
        shadow = self.source / "sdk"
        shadow.mkdir()
        with self.assertRaises(ValueError):
            self.read()
        shadow.rmdir()
        (self.source / "bad.js").symlink_to("game.js")
        with self.assertRaises(ValueError):
            self.read()

    def test_invalid_manifest_and_external_assets(self):
        m, _ = self.read()
        for key, invalid in (("version", "../2"), ("id", "race"), ("title", {"zh": "标题"}),
                             ("entry", "/index.html"), ("pads", {"min": 2, "max": 1})):
            with self.assertRaises(ValueError):
                motion.metadata({**m, key: invalid}, "beacon-pilot")
        p = self.source / "index.html"
        html = p.read_text()
        for url in ("../game.js", "missing.js", "https://example.com/lib.js"):
            p.write_text(html.replace("round.js", url))
            with self.assertRaises(ValueError):
                self.read()

    def test_profile_origin_and_missing_attestations(self):
        r = json.loads((motion.KIT / "template/submission.json").read_text())
        with self.assertRaises(ValueError):
            motion.credit(r)
        r.update(rights="Original", changes="First", tutorial={"zh": "左倾", "en": "Tilt left"})
        r["hardware"]["notes"] = "Not tested"
        r["developer"].update(name="Example")
        profiles = r["developer"]["profiles"]
        profiles["cn"] = "https://ai-passport.folotoy.cn/creators/?id=1"
        motion.credit(r)
        profiles["us"] = profiles["cn"]
        with self.assertRaises(ValueError):
            motion.credit(r)


if __name__ == "__main__":
    unittest.main()
