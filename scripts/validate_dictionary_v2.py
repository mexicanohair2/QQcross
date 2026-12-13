#!/usr/bin/env python3
"""Fail-closed structural and certification-gate validator for QQCross Dictionary v2.
This checks evidence fields and consistency; it cannot prove linguistic correctness.
"""
from __future__ import annotations
import argparse, json, re, sys
from collections import Counter
from pathlib import Path

STATUSES = {"candidate", "lexical_review", "editorial_review", "needs_revision", "quarantine", "rejected", "verified"}
DIFFICULTIES = {"easy", "medium", "hard", "unassigned"}
PARTS = {"noun", "verb", "adjective", "adverb", "pronoun", "numeral", "interjection", "other", "unassigned"}
LICENSES = {"CC0-1.0", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "CC-BY-4.0", "CC-BY-SA-4.0", "public-domain", "proprietary-authorized", "unknown"}
CHECKS = ("word_exists", "orthography", "lemma", "part_of_speech", "meaning", "length", "category", "difficulty", "definition", "clues", "ambiguity", "duplicates", "license_and_provenance", "generator_compatibility", "independent_editorial_review")
CYR = re.compile(r"^[А-ЯЁа-яё]+$")

def norm(s: str) -> str:
    return re.sub(r"\s+", "", s.strip().lower()).replace("ё", "е")

def fail(errors: list[str], where: str, message: str) -> None:
    errors.append(f"{where}: {message}")

def validate_record(r: object, i: int) -> list[str]:
    e: list[str] = []; p = f"record[{i}]"
    if not isinstance(r, dict): return [f"{p}: expected object"]
    required = ("id", "answer", "normalized_answer", "lemma", "length", "part_of_speech", "category", "difficulty", "definitions", "clues", "semantic_notes", "source_refs", "license_status", "verification_status", "batch_id", "reviewer_status", "generator_compatibility", "created_at", "verification_checks")
    for k in required:
        if k not in r: fail(e, p, f"missing {k}")
    if e: return e
    for k in ("id", "category", "batch_id", "created_at"):
        if not isinstance(r[k], str) or not r[k].strip(): fail(e, p, f"{k} must be a non-empty string")
    a, n = r["answer"], r["normalized_answer"]
    if not isinstance(a, str) or not CYR.fullmatch(a): fail(e, p, "answer must contain Cyrillic letters only")
    else:
        if not 2 <= len(a) <= 64: fail(e, p, "answer length must be 2..64; scanword filtering is separate")
        if r["length"] != len(a): fail(e, p, "length mismatch")
        if not isinstance(n, str) or n != norm(a): fail(e, p, "normalized_answer mismatch (lowercase, ё→е)")
    if r["part_of_speech"] not in PARTS: fail(e, p, "invalid part_of_speech")
    if r["difficulty"] not in DIFFICULTIES: fail(e, p, "invalid difficulty")
    if r["verification_status"] not in STATUSES: fail(e, p, "invalid verification_status")
    if r["license_status"] not in LICENSES: fail(e, p, "invalid license_status")
    if r["reviewer_status"] not in {"not_reviewed", "in_review", "revision_required", "independent_approved"}: fail(e, p, "invalid reviewer_status")
    if not isinstance(r["source_refs"], list) or not r["source_refs"] or any(not isinstance(x, dict) or not all(isinstance(x.get(k), str) and x[k].strip() for k in ("name", "url", "license", "record_locator")) for x in r["source_refs"]):
        fail(e, p, "source_refs must contain name, url, license and record_locator for every source")
    if isinstance(r["source_refs"], list):
        for s in r["source_refs"]:
            if isinstance(s, dict):
                if s.get("license") not in LICENSES: fail(e, p, "source has unknown/unregistered license; quarantine required")
                if not isinstance(s.get("url"), str) or not s["url"].startswith(("https://", "http://")): fail(e, p, "source URL must be http(s)")
    if not isinstance(r["definitions"], list) or not r["definitions"]: fail(e, p, "definitions must be a non-empty array")
    else:
        sense_ids = set()
        for j, d in enumerate(r["definitions"]):
            if not isinstance(d, dict) or not isinstance(d.get("text"), str) or len(d["text"].strip()) < 8 or not isinstance(d.get("sense_id"), str) or not d["sense_id"].strip(): fail(e, p, f"definition[{j}] requires sense_id and meaningful text")
            elif d["sense_id"] in sense_ids: fail(e, p, f"duplicate definition sense_id: {d['sense_id']}")
            else: sense_ids.add(d["sense_id"])
    if not isinstance(r["clues"], list) or not r["clues"]: fail(e, p, "clues must be a non-empty array")
    else:
        for j, c in enumerate(r["clues"]):
            if not isinstance(c, dict) or not isinstance(c.get("text"), str) or not 3 <= len(c["text"].strip()) <= 120: fail(e, p, f"clue[{j}] text must be 3..120 characters")
            elif c["text"].strip().casefold() == a.casefold(): fail(e, p, f"clue[{j}] directly reveals the answer")
            elif c.get("clue_type") not in {"definition", "synonym", "description", "function", "association", "general_knowledge"}: fail(e, p, f"clue[{j}] has invalid clue_type")
            elif c.get("difficulty") not in DIFFICULTIES: fail(e, p, f"clue[{j}] has invalid difficulty")
    if not isinstance(r["semantic_notes"], str): fail(e, p, "semantic_notes must be a string")
    if not isinstance(r["generator_compatibility"], dict): fail(e, p, "generator_compatibility must be an object")
    checks = r["verification_checks"]
    if not isinstance(checks, dict): fail(e, p, "verification_checks must be an object")
    else:
        missing = [k for k in CHECKS if checks.get(k) is not True]
        extra = sorted(set(checks) - set(CHECKS))
        if extra: fail(e, p, f"unknown verification checks: {extra}")
        if r["verification_status"] == "verified" and missing: fail(e, p, f"verified blocked: checks not explicitly true: {missing}")
    if r["verification_status"] == "verified":
        if r["reviewer_status"] != "independent_approved": fail(e, p, "verified requires reviewer_status=independent_approved")
        if r["license_status"] == "unknown": fail(e, p, "verified cannot use unknown license")
        if isinstance(r["source_refs"], list) and any(isinstance(s, dict) and s.get("license") == "unknown" for s in r["source_refs"]): fail(e, p, "verified cannot cite a source with unknown license")
        if r["difficulty"] == "unassigned" or r["part_of_speech"] == "unassigned": fail(e, p, "verified cannot have unassigned difficulty/POS")
        if not isinstance(r["generator_compatibility"], dict) or not r["generator_compatibility"].get("reviewed", False): fail(e, p, "verified requires reviewed generator compatibility")
    if r["verification_status"] == "quarantine" and r["license_status"] != "unknown" and r["reviewer_status"] == "independent_approved":
        fail(e, p, "quarantine record has contradictory license/reviewer state")
    return e

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__); ap.add_argument("file", help="JSON array or JSONL batch")
    args = ap.parse_args(); path = Path(args.file)
    try:
        raw = path.read_text(encoding="utf-8-sig")
        if path.suffix.lower() == ".jsonl": rows = [json.loads(x) for x in raw.splitlines() if x.strip()]
        else:
            data = json.loads(raw); rows = data if isinstance(data, list) else [data]
    except Exception as ex:
        print(f"FATAL: {ex}"); return 2
    errors: list[str] = []; seen_ids: set[str] = set(); seen_answers: dict[str, int] = {}; counts = Counter()
    for i, r in enumerate(rows, 1):
        errors.extend(validate_record(r, i))
        if isinstance(r, dict):
            counts[str(r.get("verification_status", "missing"))] += 1
            rid = r.get("id")
            if isinstance(rid, str):
                if rid in seen_ids: fail(errors, f"record[{i}]", f"duplicate id {rid}")
                seen_ids.add(rid)
            n = r.get("normalized_answer")
            if isinstance(n, str) and n:
                key = norm(n)
                if key in seen_answers: fail(errors, f"record[{i}]", f"duplicate normalized answer also at record[{seen_answers[key]}]: {key}; reconcile, do not silently delete variants")
                else: seen_answers[key] = i
    print(f"Records: {len(rows)} | Unique IDs: {len(seen_ids)} | Unique normalized answers: {len(seen_answers)}")
    print("Statuses: " + ", ".join(f"{k}={v}" for k,v in sorted(counts.items())))
    if errors:
        print(f"FAIL: {len(errors)} issue(s)")
        for x in errors: print("- " + x)
        return 1
    print("PASS: structure, normalization, provenance, license registry, clue shape, status gates and duplicate checks")
    print("NOTE: PASS is not semantic certification; human independent editorial approval is still required.")
    return 0

if __name__ == "__main__": sys.exit(main())
