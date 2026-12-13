#!/usr/bin/env python3
"""Import OpenRussian noun/verb/adjective TSV exports into a quarantined intake JSONL.

This is a provenance-preserving intake adapter, not a dictionary certifier.
It deliberately does not import translations, definitions, or clues.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path

SOURCE_ID = "openrussian_dictionary_data"
SOURCE_URL = "https://github.com/Badestrand/russian-dictionary"
LICENSE = "CC-BY-SA-4.0"
TABLES = {
    "nouns": "noun",
    "verbs": "verb",
    "adjectives": "adjective",
}
CYRILLIC = re.compile(r"^[А-ЯЁа-яё]+$")


def normalize(answer: str) -> str:
    return answer.lower().replace("ё", "е")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def import_table(path: Path, table: str, export_date: str) -> tuple[list[dict], dict]:
    if table not in TABLES:
        raise ValueError(f"Unsupported table: {table}")
    checksum = sha256_file(path)
    rows: list[dict] = []
    stats = {
        "table": table,
        "file": path.name,
        "sha256": checksum,
        "rows_seen": 0,
        "accepted": 0,
        "rejected_invalid_answer": 0,
        "rejected_one_letter": 0,
        "rejected_too_long": 0,
        "duplicate_normalized_answers_preserved": 0,
    }
    seen: set[str] = set()
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, delimiter="\t")
        if not reader.fieldnames or "bare" not in reader.fieldnames:
            raise ValueError(f"{path}: missing required TSV column 'bare'")
        for row_number, row in enumerate(reader, start=2):
            stats["rows_seen"] += 1
            answer = (row.get("bare") or "").strip()
            if not CYRILLIC.fullmatch(answer):
                stats["rejected_invalid_answer"] += 1
                continue
            if len(answer) == 1:
                stats["rejected_one_letter"] += 1
                continue
            if len(answer) > 64:
                stats["rejected_too_long"] += 1
                continue
            normalized = normalize(answer)
            # Do not silently merge homographs across POS tables. Within one table,
            # retain the first source row and count later exact normalized duplicates.
            if normalized in seen:
                stats["rejected_duplicate_same_table"] += 1
                continue
            seen.add(normalized)
            row_locator = f"{path.name}:row:{row_number}"
            record_id = hashlib.sha256(
                f"{SOURCE_ID}|{table}|{row_number}|{normalized}".encode("utf-8")
            ).hexdigest()[:20]
            rows.append({
                "intake_id": f"OR-{record_id}",
                "answer": answer,
                "normalized_answer": normalized,
                "length": len(answer),
                "part_of_speech": TABLES[table],
                "intake_status": "candidate",
                "verification_status": "candidate",
                "definitions": [],
                "clues": [],
                "source_refs": [{
                    "name": "OpenRussian Dictionary Data",
                    "url": SOURCE_URL,
                    "license": LICENSE,
                    "record_locator": row_locator,
                    "attribution": "OpenRussian Dictionary Data; CC BY-SA 4.0; QQCross has not modified the source entry.",
                    "export_date": export_date,
                    "source_file_sha256": checksum,
                    "source_table": table,
                }],
                "notes": [
                    "Quarantined intake only; not a verified QQCross dictionary entry.",
                    "OpenRussian English/German translations are intentionally not copied.",
                    "Russian definition and original QQCross clue are still required.",
                    "CC BY-SA 4.0 attribution and ShareAlike obligations apply to adapted redistributed source data."
                ],
            })
            stats["accepted"] += 1
    return rows, stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export-date", required=True, help="Date of the actual TogetherDB export (YYYY-MM-DD)")
    parser.add_argument("--nouns", required=True, type=Path)
    parser.add_argument("--verbs", required=True, type=Path)
    parser.add_argument("--adjectives", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path, help="Output JSONL path in a quarantined intake area")
    args = parser.parse_args()
    try:
        date.fromisoformat(args.export_date)
        all_rows: list[dict] = []
        reports = []
        for table, path in (("nouns", args.nouns), ("verbs", args.verbs), ("adjectives", args.adjectives)):
            rows, stats = import_table(path, table, args.export_date)
            all_rows.extend(rows)
            reports.append(stats)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w", encoding="utf-8", newline="\n") as stream:
            for record in all_rows:
                stream.write(json.dumps(record, ensure_ascii=False, sort_keys=True) + "\n")
        manifest = {
            "source_id": SOURCE_ID,
            "source_url": SOURCE_URL,
            "license": LICENSE,
            "export_date": args.export_date,
            "generated_at": date.today().isoformat(),
            "output_file": args.out.name,
            "output_records": len(all_rows),
            "tables": reports,
            "status": "quarantined_candidate_intake",
            "production_imported": False,
            "semantic_certification": False,
        }
        manifest_path = args.out.with_suffix(args.out.suffix + ".manifest.json")
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(manifest, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        print(f"FATAL: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
