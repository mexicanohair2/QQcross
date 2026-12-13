import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "import_openrussian_candidates.py"
sys.path.insert(0, str(SCRIPT.parent))


class OpenRussianImportTests(unittest.TestCase):
    def write_tsv(self, path: Path, rows: list[dict]) -> None:
        fields = ["bare", "accented", "translations_en"]
        with path.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=fields, delimiter="\t")
            writer.writeheader()
            writer.writerows(rows)

    def test_import_is_quarantined_and_provenance_preserving(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            nouns = root / "nouns.tsv"
            verbs = root / "verbs.tsv"
            adjectives = root / "adjectives.tsv"
            self.write_tsv(nouns, [
                {"bare": "кошка", "accented": "ко'шка", "translations_en": "cat"},
                {"bare": "ёж", "accented": "ёж", "translations_en": "hedgehog"},
                {"bare": "я", "accented": "я", "translations_en": "I"},
                {"bare": "кошка", "accented": "ко'шка", "translations_en": "duplicate"},
                {"bare": "hello", "accented": "", "translations_en": "bad"},
                {"bare": "кошка-дом", "accented": "", "translations_en": "phrase"},
            ])
            self.write_tsv(verbs, [{"bare": "бежать", "accented": "", "translations_en": "run"}])
            self.write_tsv(adjectives, [{"bare": "синий", "accented": "", "translations_en": "blue"}])
            out = root / "quarantine" / "openrussian.jsonl"
            run = subprocess.run([
                sys.executable, str(SCRIPT), "--export-date", "2026-12-13",
                "--nouns", str(nouns), "--verbs", str(verbs),
                "--adjectives", str(adjectives), "--out", str(out)
            ], capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            records = [json.loads(line) for line in out.read_text(encoding="utf-8").splitlines()]
            self.assertEqual([r["answer"] for r in records], ["кошка", "ёж", "кошка", "бежать", "синий"])
            self.assertTrue(all(r["verification_status"] == "candidate" for r in records))
            self.assertTrue(all(r["definitions"] == [] and r["clues"] == [] for r in records))
            self.assertTrue(all(r["source_refs"][0]["license"] == "CC-BY-SA-4.0" for r in records))
            self.assertTrue(all("source_file_sha256" in r["source_refs"][0] for r in records))
            manifest = json.loads(Path(str(out) + ".manifest.json").read_text(encoding="utf-8"))
            self.assertFalse(manifest["production_imported"])
            self.assertFalse(manifest["semantic_certification"])
            self.assertEqual(manifest["output_records"], 5)
            self.assertEqual(manifest["tables"][0]["rejected_one_letter"], 1)
            self.assertEqual(manifest["tables"][0]["duplicate_normalized_answers_preserved"], 1)

    def test_rejects_missing_bare_column(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            bad = root / "bad.tsv"
            bad.write_text("word\ttranslation\nслово\tword\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                from import_openrussian_candidates import import_table
                import_table(bad, "nouns", "2026-12-13")


if __name__ == "__main__":
    unittest.main()
