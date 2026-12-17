#!/usr/bin/env python3
"""Fail-closed structural and certification-gate validator for QQCross Dictionary v2.
This checks evidence fields and consistency; it cannot prove linguistic correctness.
"""
from __future__ import annotations
import argparse, json, re, sys
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

STATUSES = {"candidate", "lexical_review", "editorial_review", "needs_revision", "quarantine", "rejected", "verified"}
DIFFICULTIES = {"easy", "medium", "hard", "unassigned"}
PARTS = {"noun", "verb", "adjective", "adverb", "pronoun", "numeral", "interjection", "other", "unassigned"}
LICENSES = {"CC0-1.0", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "CC-BY-4.0", "CC-BY-SA-4.0", "public-domain", "proprietary-authorized", "unknown"}
CHECKS = ("word_exists", "orthography", "lemma", "part_of_speech", "meaning", "length", "category", "difficulty", "definition", "clues", "ambiguity", "duplicates", "license_and_provenance", "generator_compatibility", "independent_editorial_review")
ALLOWED_FIELDS = {"id", "answer", "normalized_answer", "lemma", "length", "part_of_speech", "category", "difficulty", "frequency_rank", "definitions", "clues", "semantic_notes", "source_refs", "license_status", "verification_status", "batch_id", "reviewer_status", "generator_compatibility", "created_at", "verification_checks", "created_by", "verification_evidence", "certification"}
CYR = re.compile(r"^[А-ЯЁа-яё]+$")

def norm(s: str) -> str:
    return re.sub(r"\s+", "", s.strip().lower()).replace("ё", "е")

def fail(errors: list[str], where: str, message: str) -> None:
    errors.append(f"{where}: {message}")

RFC3339_DATETIME = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}[Tt][0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:[Zz]|[+-][0-9]{2}:[0-9]{2})")

def valid_datetime(value: object) -> bool:
    # datetime.fromisoformat is intentionally more permissive than JSON Schema's
    # date-time/RFC 3339 format (for example, it accepts a space instead of T and
    # timestamps without seconds). Apply the wire-format grammar before parsing.
    if not isinstance(value, str) or RFC3339_DATETIME.fullmatch(value) is None:
        return False
    normalized = value[:-1] + "+00:00" if value[-1:].lower() == "z" else value
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return False
    return parsed.tzinfo is not None and parsed.utcoffset() is not None

def contains_answer_token(text: str, answer: str) -> bool:
    answer_key = norm(answer)
    return any(norm(token) == answer_key for token in re.findall(r"[А-ЯЁа-яё]+", text))

def validate_record(r: object, i: int) -> list[str]:
    e: list[str] = []; p = f"record[{i}]"
    if not isinstance(r, dict): return [f"{p}: expected object"]
    required = ("id", "answer", "normalized_answer", "lemma", "length", "part_of_speech", "category", "difficulty", "definitions", "clues", "semantic_notes", "source_refs", "license_status", "verification_status", "batch_id", "reviewer_status", "generator_compatibility", "created_at", "verification_checks")
    for k in required:
        if k not in r: fail(e, p, f"missing {k}")
    if e: return e
    for key in sorted(set(r) - ALLOWED_FIELDS):
        fail(e, p, f"unknown field {key}")
    if "frequency_rank" in r and r["frequency_rank"] is not None:
        if type(r["frequency_rank"]) is not int or r["frequency_rank"] < 1:
            fail(e, p, "frequency_rank must be a positive integer or null")
    for k in ("id", "category", "batch_id"):
        if not isinstance(r[k], str) or not r[k].strip(): fail(e, p, f"{k} must be a non-empty string")
    if not valid_datetime(r["created_at"]): fail(e, p, "created_at must be an ISO 8601 timestamp with timezone")
    if not isinstance(r["lemma"], str) or not r["lemma"].strip(): fail(e, p, "lemma must be a non-empty string")
    a, n = r["answer"], r["normalized_answer"]
    answer_is_valid = isinstance(a, str) and CYR.fullmatch(a) is not None
    if not answer_is_valid: fail(e, p, "answer must contain Cyrillic letters only")
    else:
        if not 2 <= len(a) <= 64: fail(e, p, "answer length must be 2..64; scanword filtering is separate")
        if type(r["length"]) is not int:
            fail(e, p, "length must be an integer")
        elif r["length"] != len(a):
            fail(e, p, "length mismatch")
        if not isinstance(n, str) or n != norm(a): fail(e, p, "normalized_answer mismatch (lowercase, ё→е)")
    if not isinstance(r["part_of_speech"], str) or r["part_of_speech"] not in PARTS: fail(e, p, "invalid part_of_speech")
    if not isinstance(r["difficulty"], str) or r["difficulty"] not in DIFFICULTIES: fail(e, p, "invalid difficulty")
    if not isinstance(r["verification_status"], str) or r["verification_status"] not in STATUSES: fail(e, p, "invalid verification_status")
    if not isinstance(r["license_status"], str) or r["license_status"] not in LICENSES: fail(e, p, "invalid license_status")
    if not isinstance(r["reviewer_status"], str) or r["reviewer_status"] not in {"not_reviewed", "in_review", "revision_required", "independent_approved"}: fail(e, p, "invalid reviewer_status")
    if not isinstance(r["source_refs"], list) or not r["source_refs"] or any(not isinstance(x, dict) or not all(isinstance(x.get(k), str) and x[k].strip() for k in ("name", "url", "license", "record_locator")) for x in r["source_refs"]):
        fail(e, p, "source_refs must contain name, url, license and record_locator for every source")
    if isinstance(r["source_refs"], list):
        for s in r["source_refs"]:
            if isinstance(s, dict):
                extra_source_fields = sorted(set(s) - {"name", "url", "license", "record_locator", "attribution", "commercial_use"})
                if extra_source_fields:
                    fail(e, p, f"unknown source reference fields: {extra_source_fields}")
                source_license = s.get("license")
                if not isinstance(source_license, str) or source_license not in LICENSES: fail(e, p, "source has unknown/unregistered license; quarantine required")
                source_url = s.get("url")
                try:
                    parsed_url = urlsplit(source_url) if isinstance(source_url, str) else None
                except ValueError:
                    parsed_url = None
                if not parsed_url or parsed_url.scheme not in {"https", "http"} or not parsed_url.netloc:
                    fail(e, p, "source URL must be an absolute http(s) URL")
                if "attribution" in s and not isinstance(s["attribution"], str):
                    fail(e, p, "source attribution must be a string")
                if "commercial_use" in s and not isinstance(s["commercial_use"], bool):
                    fail(e, p, "source commercial_use must be a boolean")
    if not isinstance(r["definitions"], list) or not r["definitions"]: fail(e, p, "definitions must be a non-empty array")
    else:
        sense_ids = set()
        for j, d in enumerate(r["definitions"]):
            if not isinstance(d, dict):
                fail(e, p, f"definition[{j}] must be an object")
                continue
            extra_definition_fields = sorted(set(d) - {"sense_id", "text", "source_ref"})
            if extra_definition_fields:
                fail(e, p, f"unknown definition fields for definition[{j}]: {extra_definition_fields}")
            if not isinstance(d.get("text"), str) or len(d["text"].strip()) < 8 or not isinstance(d.get("sense_id"), str) or not d["sense_id"].strip():
                fail(e, p, f"definition[{j}] requires sense_id and meaningful text")
            elif "source_ref" in d and d["source_ref"] is not None and not isinstance(d["source_ref"], str):
                fail(e, p, f"definition[{j}] source_ref must be a string or null")
            elif answer_is_valid and contains_answer_token(d["text"], a):
                fail(e, p, f"definition[{j}] directly reveals the answer")
            elif d["sense_id"] in sense_ids:
                fail(e, p, f"duplicate definition sense_id: {d['sense_id']}")
            else:
                sense_ids.add(d["sense_id"])
    if not isinstance(r["clues"], list) or not r["clues"]: fail(e, p, "clues must be a non-empty array")
    else:
        for j, c in enumerate(r["clues"]):
            if not isinstance(c, dict):
                fail(e, p, f"clue[{j}] must be an object")
                continue
            extra_clue_fields = sorted(set(c) - {"text", "clue_type", "difficulty"})
            if extra_clue_fields:
                fail(e, p, f"unknown clue fields for clue[{j}]: {extra_clue_fields}")
            if not isinstance(c.get("text"), str) or not 3 <= len(c["text"].strip()) <= 120:
                fail(e, p, f"clue[{j}] text must be 3..120 characters")
            elif answer_is_valid and contains_answer_token(c["text"], a):
                fail(e, p, f"clue[{j}] directly reveals the answer")
            elif not isinstance(c.get("clue_type"), str) or c.get("clue_type") not in {"definition", "synonym", "description", "function", "association", "general_knowledge"}:
                fail(e, p, f"clue[{j}] has invalid clue_type")
            elif not isinstance(c.get("difficulty"), str) or c.get("difficulty") not in DIFFICULTIES:
                fail(e, p, f"clue[{j}] has invalid difficulty")
    if not isinstance(r["semantic_notes"], str): fail(e, p, "semantic_notes must be a string")
    compatibility = r["generator_compatibility"]
    if not isinstance(compatibility, dict):
        fail(e, p, "generator_compatibility must be an object")
    else:
        extra_compatibility_fields = sorted(set(compatibility) - {"reviewed", "scanword_eligible", "right_down_eligible", "notes"})
        if extra_compatibility_fields:
            fail(e, p, f"unknown generator_compatibility fields: {extra_compatibility_fields}")
        if "reviewed" not in compatibility or not isinstance(compatibility["reviewed"], bool):
            fail(e, p, "generator_compatibility.reviewed must be a boolean")
        for key in ("scanword_eligible", "right_down_eligible"):
            if key in compatibility and not isinstance(compatibility[key], bool):
                fail(e, p, f"generator_compatibility.{key} must be a boolean")
        if "notes" in compatibility and not isinstance(compatibility["notes"], str):
            fail(e, p, "generator_compatibility.notes must be a string")
    checks = r["verification_checks"]
    if not isinstance(checks, dict):
        fail(e, p, "verification_checks must be an object")
    else:
        missing_keys = [k for k in CHECKS if k not in checks]
        invalid_values = [k for k in CHECKS if k in checks and not isinstance(checks[k], bool)]
        missing_true = [k for k in CHECKS if checks.get(k) is not True]
        extra = sorted(set(checks) - set(CHECKS))
        if missing_keys: fail(e, p, f"missing verification checks: {missing_keys}")
        if invalid_values: fail(e, p, f"verification checks must be booleans: {invalid_values}")
        if extra: fail(e, p, f"unknown verification checks: {extra}")
        if r["verification_status"] == "verified" and missing_true: fail(e, p, f"verified blocked: checks not explicitly true: {missing_true}")
    if r["verification_status"] == "verified":
        # A true flag is only a claim. Every gate must have traceable evidence.
        evidence = r.get("verification_evidence")
        if not isinstance(evidence, dict):
            fail(e, p, "verified requires verification_evidence object")
        else:
            missing_evidence = [k for k in CHECKS if k not in evidence]
            extra_evidence = sorted(set(evidence) - set(CHECKS))
            if missing_evidence: fail(e, p, f"missing verification evidence: {missing_evidence}")
            if extra_evidence: fail(e, p, f"unknown verification evidence: {extra_evidence}")
            for check_name in CHECKS:
                item = evidence.get(check_name)
                if not isinstance(item, dict):
                    fail(e, p, f"verification evidence {check_name} must be an object")
                    continue
                extra_item_fields = sorted(set(item) - {"reviewer_id", "reviewed_at", "evidence_refs"})
                if extra_item_fields:
                    fail(e, p, f"unknown verification evidence fields for {check_name}: {extra_item_fields}")
                if not isinstance(item.get("reviewer_id"), str) or not item["reviewer_id"].strip():
                    fail(e, p, f"verification evidence {check_name} requires reviewer_id")
                if not valid_datetime(item.get("reviewed_at")):
                    fail(e, p, f"verification evidence {check_name} requires timezone-aware reviewed_at")
                refs = item.get("evidence_refs")
                if not isinstance(refs, list) or not refs or any(not isinstance(ref, str) or not ref.strip() for ref in refs):
                    fail(e, p, f"verification evidence {check_name} requires non-empty evidence_refs")
        certification = r.get("certification")
        if not isinstance(certification, dict):
            fail(e, p, "verified requires certification object")
        else:
            extra_certification_fields = sorted(set(certification) - {"reviewer_id", "reviewed_at"})
            if extra_certification_fields:
                fail(e, p, f"unknown certification fields: {extra_certification_fields}")
            if not isinstance(certification.get("reviewer_id"), str) or not certification["reviewer_id"].strip():
                fail(e, p, "certification requires reviewer_id")
            if not valid_datetime(certification.get("reviewed_at")):
                fail(e, p, "certification requires timezone-aware reviewed_at")
            creator = r.get("created_by")
            reviewer = certification.get("reviewer_id")
            independent_evidence = evidence.get("independent_editorial_review") if isinstance(evidence, dict) else None
            if isinstance(independent_evidence, dict) and independent_evidence.get("reviewer_id") != reviewer:
                fail(e, p, "certification reviewer must match independent_editorial_review evidence reviewer_id")
            if not isinstance(creator, str) or not creator.strip():
                fail(e, p, "verified requires created_by")
            elif isinstance(reviewer, str) and reviewer == creator:
                fail(e, p, "certification reviewer must differ from created_by")
        if isinstance(r["source_refs"], list):
            source_licenses = [
                s.get("license") for s in r["source_refs"] if isinstance(s, dict)
            ]
            # Validate types before set membership: malformed JSON values such as
            # arrays/objects are unhashable and must produce a validation error,
            # never an uncaught TypeError that aborts the whole batch.
            if (
                not source_licenses
                or any(not isinstance(license_id, str) for license_id in source_licenses)
                or len(set(source_licenses)) != 1
                or r["license_status"] not in source_licenses
            ):
                fail(e, p, "verified license_status must match the single license declared by all source_refs")
        if r["reviewer_status"] != "independent_approved": fail(e, p, "verified requires reviewer_status=independent_approved")
        if r["license_status"] == "unknown": fail(e, p, "verified cannot use unknown license")
        if isinstance(r["source_refs"], list) and any(isinstance(s, dict) and s.get("license") == "unknown" for s in r["source_refs"]): fail(e, p, "verified cannot cite a source with unknown license")
        if r["difficulty"] == "unassigned" or r["part_of_speech"] == "unassigned": fail(e, p, "verified cannot have unassigned difficulty/POS")
        if not isinstance(r["generator_compatibility"], dict) or r["generator_compatibility"].get("reviewed") is not True: fail(e, p, "verified requires reviewed generator compatibility")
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
