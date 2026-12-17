import importlib.util, unittest
from pathlib import Path
P=Path(__file__).parents[1]/"scripts"/"validate_dictionary_v2.py"
spec=importlib.util.spec_from_file_location("v",P); v=importlib.util.module_from_spec(spec); spec.loader.exec_module(v)

def row():
    return {"id":"T-1","answer":"ЁЛКА","normalized_answer":"елка","lemma":"ёлка","length":4,"part_of_speech":"noun","category":"растения","difficulty":"easy","definitions":[{"sense_id":"1","text":"Хвойное дерево с короткими иглами."}],"clues":[{"text":"Хвойное дерево с короткими иглами.","clue_type":"definition","difficulty":"easy"}],"semantic_notes":"Тестовая запись; не является реальной сертификацией.","source_refs":[{"name":"Test source","url":"https://example.org/dict","license":"CC0-1.0","record_locator":"entry-1"}],"license_status":"CC0-1.0","verification_status":"candidate","batch_id":"TEST-001","reviewer_status":"not_reviewed","generator_compatibility":{"reviewed":False},"created_at":"2026-12-13T00:00:00Z","verification_checks":{k:False for k in v.CHECKS}}

def evidence(reviewer="editor-2"):
    return {k: {"reviewer_id": reviewer, "reviewed_at": "2026-12-16T12:00:00Z", "evidence_refs": [f"qa://{k}/T-1"]} for k in v.CHECKS}

def certify(r, reviewer="editor-2"):
    r.update(created_by="editor-1", certification={"reviewer_id": reviewer, "reviewed_at": "2026-12-16T12:00:00Z"}, verification_evidence=evidence(reviewer))
    return r

class GateTests(unittest.TestCase):
    def test_json_schema_matches_validator_license_and_normalization_contract(self):
        schema_path=v.Path(__file__).parents[1]/"schemas"/"dictionary-entry-v2.schema.json"
        schema=v.json.loads(schema_path.read_text(encoding="utf-8"))
        source_license_enum=schema["properties"]["source_refs"]["items"]["properties"]["license"]["enum"]
        self.assertEqual(set(source_license_enum), v.LICENSES)
        self.assertEqual(schema["properties"]["normalized_answer"]["pattern"], "^[а-я]{2,64}$")

    def test_source_refs_reject_unknown_fields_in_schema_and_validator(self):
        r=row()
        r["source_refs"][0]["unreviewed_override"] = True
        errors=v.validate_record(r,1)
        self.assertTrue(any("unknown source reference fields" in x for x in errors))
        schema_path=v.Path(__file__).parents[1]/"schemas"/"dictionary-entry-v2.schema.json"
        schema=v.json.loads(schema_path.read_text(encoding="utf-8"))
        self.assertIs(schema["properties"]["source_refs"]["items"].get("additionalProperties"), False)

    def test_definitions_clues_and_generator_compatibility_reject_unknown_fields(self):
        cases = (
            ("definitions", "unexpected_definition_field", "unknown definition fields"),
            ("clues", "unexpected_clue_field", "unknown clue fields"),
            ("generator_compatibility", "unexpected_compatibility_field", "unknown generator_compatibility fields"),
        )
        for field, extra, expected in cases:
            with self.subTest(field=field):
                r=row()
                if field == "definitions":
                    r[field][0][extra] = True
                elif field == "clues":
                    r[field][0][extra] = True
                else:
                    r[field][extra] = True
                errors=v.validate_record(r,1)
                self.assertTrue(any(expected in x for x in errors))

        schema_path=v.Path(__file__).parents[1]/"schemas"/"dictionary-entry-v2.schema.json"
        schema=v.json.loads(schema_path.read_text(encoding="utf-8"))
        self.assertIs(schema["properties"]["definitions"]["items"].get("additionalProperties"), False)
        self.assertIs(schema["properties"]["clues"]["items"].get("additionalProperties"), False)
        self.assertIs(schema["properties"]["generator_compatibility"].get("additionalProperties"), False)

    def test_candidate_valid(self): self.assertEqual(v.validate_record(row(),1),[])
    def test_all_non_verified_statuses_keep_legacy_minimum_fields(self):
        for status in ("candidate", "lexical_review", "editorial_review", "needs_revision", "quarantine", "rejected"):
            with self.subTest(status=status):
                r = row()
                r["verification_status"] = status
                self.assertEqual(v.validate_record(r, 1), [])
    def test_fully_reviewed_verified_record_passes_gate(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r)
        self.assertEqual(v.validate_record(r,1),[])
    def test_verified_cannot_skip_checks(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",generator_compatibility={"reviewed":True}); certify(r)
        self.assertTrue(any("verified blocked" in x for x in v.validate_record(r,1)))
    def test_verified_requires_independent_reviewer(self):
        r=row(); r.update(verification_status="verified",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r)
        self.assertTrue(any("independent_approved" in x for x in v.validate_record(r,1)))
    def test_verified_requires_generator_review(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":False})
        self.assertTrue(any("generator compatibility" in x for x in v.validate_record(r,1)))
    def test_unknown_license_rejected_for_verified(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",license_status="unknown",source_refs=[{"name":"x","url":"https://x.test","license":"unknown","record_locator":"x"}],verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r)
        self.assertTrue(any("unknown license" in x for x in v.validate_record(r,1)))
    def test_verified_cannot_use_unknown_source_license(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True},source_refs=[{"name":"x","url":"https://x.test","license":"unknown","record_locator":"x"}]); certify(r)
        self.assertTrue(any("source with unknown license" in x for x in v.validate_record(r,1)))
    def test_bad_normalization(self):
        r=row(); r["normalized_answer"]="ёлка"
        self.assertTrue(any("normalized_answer mismatch" in x for x in v.validate_record(r,1)))
    def test_bad_length(self):
        r=row(); r["length"]=5
        self.assertTrue(any("length mismatch" in x for x in v.validate_record(r,1)))

    def test_length_must_be_an_integer_not_float_or_boolean(self):
        for invalid_length in (4.0, True, "4"):
            with self.subTest(length=invalid_length):
                r = row()
                r["length"] = invalid_length
                self.assertTrue(any("length must be an integer" in x for x in v.validate_record(r, 1)))
    def test_non_cyrillic_answer(self):
        r=row(); r["answer"]="TREE"
        self.assertTrue(any("Cyrillic" in x for x in v.validate_record(r,1)))
    def test_missing_source_locator(self):
        r=row(); r["source_refs"]=[{"name":"x","url":"https://x.test","license":"CC0-1.0"}]
        self.assertTrue(any("record_locator" in x for x in v.validate_record(r,1)))
    def test_answer_leakage(self):
        r=row(); r["clues"][0]["text"]="ЁЛКА"
        self.assertTrue(any("reveals the answer" in x for x in v.validate_record(r,1)))
    def test_unknown_check_key(self):
        r=row(); r["verification_checks"]["looks_good"]=True
        self.assertTrue(any("unknown verification checks" in x for x in v.validate_record(r,1)))
    def test_long_lexical_word_not_scanword_filtered(self):
        r=row(); r.update(answer="электростанция",normalized_answer="электростанция",lemma="электростанция",length=14)
        self.assertEqual(v.validate_record(r,1),[])

    def test_malformed_json_types_fail_closed_without_crashing(self):
        r=row()
        r["answer"]=[]
        r["part_of_speech"]=[]
        r["difficulty"]={}
        r["verification_status"]=[]
        r["license_status"]={}
        r["reviewer_status"]=[]
        r["source_refs"][0]["license"]=[]
        r["clues"][0]["clue_type"]=[]
        errors=v.validate_record(r,1)
        self.assertTrue(any("answer must contain Cyrillic" in x for x in errors))
        self.assertTrue(any("invalid part_of_speech" in x for x in errors))
        self.assertTrue(any("invalid difficulty" in x for x in errors))
        self.assertTrue(any("invalid verification_status" in x for x in errors))
        self.assertTrue(any("invalid license_status" in x for x in errors))
        self.assertTrue(any("invalid reviewer_status" in x for x in errors))
        self.assertTrue(any("unknown/unregistered license" in x for x in errors))
        self.assertTrue(any("invalid clue_type" in x for x in errors))

    def test_answer_token_leakage_detects_whole_word_not_inflected_substring(self):
        r=row()
        r["clues"][0]["text"]="Ёлка растёт в лесу."
        self.assertTrue(any("directly reveals the answer" in x for x in v.validate_record(r,1)))
        r=row()
        r["clues"][0]["text"]="Ёлочные украшения используют зимой."
        self.assertFalse(any("directly reveals the answer" in x for x in v.validate_record(r,1)))

    def test_created_at_requires_timezone_and_source_url_requires_host(self):
        r=row()
        r["created_at"]="2026-12-13"
        r["source_refs"][0]["url"]="https://"
        errors=v.validate_record(r,1)
        self.assertTrue(any("ISO 8601 timestamp with timezone" in x for x in errors))
        self.assertTrue(any("absolute http(s) URL" in x for x in errors))

    def test_created_at_must_match_rfc3339_datetime_grammar(self):
        for value in ("2026-12-17 12:00:00+00:00", "2026-12-17T12:00+00:00"):
            with self.subTest(value=value):
                r=row()
                r["created_at"]=value
                self.assertTrue(any("ISO 8601 timestamp with timezone" in x for x in v.validate_record(r,1)))

    def test_candidate_requires_all_schema_check_flags_and_boolean_reviewed_field(self):
        r=row()
        del r["verification_checks"]["word_exists"]
        r["generator_compatibility"]={}
        errors=v.validate_record(r,1)
        self.assertTrue(any("missing verification checks" in x for x in errors))
        self.assertTrue(any("generator_compatibility.reviewed must be a boolean" in x for x in errors))

    def test_rejects_unknown_top_level_fields_and_invalid_frequency_rank(self):
        r=row()
        r["unexpected"]=True
        r["frequency_rank"]=0
        errors=v.validate_record(r,1)
        self.assertTrue(any("unknown field unexpected" in x for x in errors))
        self.assertTrue(any("frequency_rank must be a positive integer or null" in x for x in errors))
    def test_definition_answer_leakage_detects_whole_word_not_inflected_substring(self):
        r=row()
        r["definitions"][0]["text"]="Ёлка — хвойное дерево."
        self.assertTrue(any("definition[0] directly reveals the answer" in x for x in v.validate_record(r,1)))
        r=row()
        r["definitions"][0]["text"]="Ёлочные ветви используют в праздничном декоре."
        self.assertFalse(any("definition[0] directly reveals the answer" in x for x in v.validate_record(r,1)))
    def test_optional_nested_schema_fields_are_type_checked(self):
        r=row()
        r["definitions"][0]["source_ref"]=[]
        r["source_refs"][0]["attribution"]=[]
        r["source_refs"][0]["commercial_use"]="yes"
        errors=v.validate_record(r,1)
        self.assertTrue(any("source_ref must be a string or null" in x for x in errors))
        self.assertTrue(any("source attribution must be a string" in x for x in errors))
        self.assertTrue(any("source commercial_use must be a boolean" in x for x in errors))

    def test_verified_requires_evidence_for_every_check(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r)
        del r["verification_evidence"]["orthography"]
        self.assertTrue(any("missing verification evidence" in x for x in v.validate_record(r,1)))

    def test_verified_rejects_same_creator_and_certifier(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r, "editor-1")
        self.assertTrue(any("must differ from created_by" in x for x in v.validate_record(r,1)))

    def test_verified_rejects_license_mismatch(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True},license_status="CC-BY-4.0"); certify(r)
        self.assertTrue(any("license_status must match" in x for x in v.validate_record(r,1)))

    def test_verified_malformed_source_license_does_not_crash(self):
        r=row()
        r.update(
            verification_status="verified",
            reviewer_status="independent_approved",
            verification_checks={k:True for k in v.CHECKS},
            generator_compatibility={"reviewed":True},
        )
        certify(r)
        r["source_refs"][0]["license"] = []
        errors = v.validate_record(r, 1)
        self.assertTrue(any("source has unknown/unregistered license" in x for x in errors))
        self.assertTrue(any("license_status must match" in x for x in errors))
    def test_verified_rejects_unknown_certification_fields(self):
        r=row()
        r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True})
        certify(r)
        r["certification"]["unreviewed_override"] = True
        self.assertTrue(any("unknown certification fields" in x for x in v.validate_record(r,1)))

    def test_verified_rejects_unknown_fields_inside_evidence_gate(self):
        r=row()
        r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True})
        certify(r)
        r["verification_evidence"]["word_exists"]["unreviewed_override"] = True
        self.assertTrue(any("unknown verification evidence fields" in x for x in v.validate_record(r,1)))
    def test_certification_reviewer_must_match_independent_review_evidence(self):
        r=row(); r.update(verification_status="verified",reviewer_status="independent_approved",verification_checks={k:True for k in v.CHECKS},generator_compatibility={"reviewed":True}); certify(r)
        r["certification"]["reviewer_id"]="editor-3"
        self.assertTrue(any("must match independent_editorial_review" in x for x in v.validate_record(r,1)))


    def test_created_at_accepts_rfc3339_fractional_seconds(self):
        for value in (
            "2026-12-17T12:00:00.123Z",
            "2026-12-17T12:00:00.123456+03:00",
        ):
            with self.subTest(value=value):
                self.assertTrue(v.valid_datetime(value))


    def test_source_url_schema_restricts_http_and_https_hosts(self):
        schema_path = v.Path(__file__).parents[1] / "schemas" / "dictionary-entry-v2.schema.json"
        schema = v.json.loads(schema_path.read_text(encoding="utf-8"))
        url_schema = schema["properties"]["source_refs"]["items"]["properties"]["url"]
        pattern = url_schema.get("pattern")
        self.assertEqual(pattern, r"^https?://[^/\s?#]+(?:[/?#]|$)")
        for url in ("https://example.org/dict", "http://example.org/dict"):
            self.assertIsNotNone(v.re.search(pattern, url))
        for url in ("ftp://example.org/dict", "https://", "https:///dict"):
            self.assertIsNone(v.re.search(pattern, url))

if __name__=="__main__": unittest.main()
