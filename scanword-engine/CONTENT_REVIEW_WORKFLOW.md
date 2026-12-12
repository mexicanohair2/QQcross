# QQCross content review workflow

## Purpose

This workflow prevents unreviewed or unsuitable material from entering the general-audience puzzle generator. Content approval is a separate gate from spelling, meaning, clue quality and duplicate checks.

## Review states

| Status | Meaning | Generator access |
|---|---|---|
| `pending` | Not yet reviewed by an authorized editor | Blocked |
| `approved` | Reviewed and suitable for the intended audience | Allowed only if every other gate passes |
| `rejected` | Reviewed and not suitable for this game | Blocked with an error |
| Any other value | Invalid workflow state | Blocked with an error |

New records default to `pending`. Do not bulk-mark records as approved.

## Approval checklist

Before setting a record to `approved`, the reviewer must confirm:

1. The entry is suitable for the intended age group and general-audience setting.
2. The word is a genuine, standalone Russian lexeme.
3. Its spelling and intended meaning are supported by traceable dictionary evidence.
4. The clue is accurate, unambiguous and does not reveal the answer.
5. The full clue and short clue both pass language and leakage checks.
6. The answer is not a duplicate and has a valid difficulty level.
7. The record contains no material that should be excluded from this game's audience or safety policy.

If any check is uncertain, leave the status as `pending` and request review. If the material is unsuitable, mark it `rejected`; do not attempt to rewrite a harmful entry into an acceptable one merely to pass validation.

## Audit trail

For every manual decision, retain:
- reviewer identity;
- review timestamp in exact ISO-8601 form;
- final status;
- concise internal rationale where a record is rejected or held for review.

Source verification is separate: source records require their own exact article reference, evidence scope, reviewer and timestamp.

## Technical enforcement

- `validateLexiconRecord` blocks `pending`, `rejected` and unknown safety states.
- `toGeneratorEntry` revalidates the record immediately before conversion.
- `toGeneratorDictionary` converts only the accepted audit collection.
- CI reports aggregate counts and issue codes only; individual answer strings are not printed.
- No review status is inferred from frequency evidence, dictionary presence or an editorial approval flag.

## Change control

Changes to this workflow or to the approval gate require tests for all states: pending, approved, rejected and invalid. The production branch must remain unchanged until the feature branch has passed its full verification suite and the integration owner approves the merge.
