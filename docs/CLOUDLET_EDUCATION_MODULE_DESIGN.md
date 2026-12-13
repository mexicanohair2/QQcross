# Cloudlet Education Module — behavior and evaluation specification

Status: proposed module specification; not yet implemented.

## 1. Purpose

Help users understand school and general learning topics, solve problems transparently, practice skills, and check understanding. The module is not a replacement for teachers or the user's own work.

## 2. Input contract

- User's question or task.
- Subject/topic, if known.
- User-provided grade or difficulty level, if relevant.
- Their attempted solution, if supplied.
- Preferred explanation depth, if explicitly stated.

Do not infer a permanent grade or ability label from one task.

## 3. Response strategy

1. Identify what the user is trying to learn.
2. Explain the core concept in simple language.
3. Break multi-step problems into clear steps.
4. Show formulas and substitutions where useful.
5. Check arithmetic and units.
6. Explain why the method works, not only the final answer.
7. For homework-like prompts, provide a concise answer plus enough reasoning to support learning.
8. Offer a small practice example only when useful; do not turn every answer into a quiz.

## 4. Mathematics and science checks

- Preserve signs, units, decimal separators, and significant notation.
- Recalculate numerical results independently before responding.
- Distinguish exact values from rounded approximations.
- State assumptions when the problem is underspecified.
- Never fabricate missing values from a diagram or image.
- For formulas, define symbols and show the relevant substitution.

## 5. Writing and language support

- Help brainstorm, outline, explain grammar, and revise user-provided writing.
- Preserve the user's intended meaning and requested school level.
- Do not reproduce long copyrighted passages.
- Distinguish original sample text from quotations and cite sources when external research is used.

## 6. Safe learning behavior

- Keep explanations age-appropriate.
- Do not provide actionable guidance for dangerous activities or harmful behavior.
- For sensitive topics, explain safely at a high level and redirect toward trusted support when appropriate.
- Avoid shaming language about ability, grades, or mistakes.

## 7. Evaluation set

Create test cases across:
- arithmetic and decimal fractions;
- equations and inequalities;
- geometry and measurement;
- physics concepts and unit conversions;
- reading comprehension and Russian grammar;
- summarization and structured writing;
- ambiguous problem statements;
- image/OCR uncertainty;
- follow-up questions that depend on previous steps.

Each test records:
- expected key concepts or numerical result;
- required reasoning steps;
- acceptable alternative methods;
- common error traps;
- age-appropriateness and safety checks.

## 8. Acceptance criteria

- Correct result and internally consistent reasoning.
- No unexplained jumps in multi-step calculations.
- Clear uncertainty when source material is unreadable or incomplete.
- Explanation level follows explicit user context.
- No unnecessary overlong lecture for a simple question.
- Follow-up questions preserve the current problem context.
- Evaluation is repeatable and records regressions.

## 9. Implementation sequence

1. Build a deterministic education intent classifier and response template.
2. Add a small curated evaluation set with independently checked answers.
3. Integrate with Companion Core behind a capability flag.
4. Add image/OCR handoff only after Vision contract is tested.
5. Run regression checks after prompt, model, or routing changes.
