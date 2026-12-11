# Modus Space

Modus Space is a web-first assistant for checking whether a proposed change fits a room and what needs verification before renovation. This is a one-month solo competition project. Prioritize one reliable, demo-ready journey from submission through re-evaluation.

## Architecture and data flow

The repository starts unscaffolded. Use these boundaries as the app takes shape.

- **Web client** — Collect room photos, floor plans, product links, dimensions, and plain-language requests. Display the verdict, supporting analysis, constraints, checklist, and recommendations. Let users answer individual checklist items.
- **Backend** — Keep model credentials and prompts server-side. Use the Turn 1 feasibility prompt for the initial submission. Keep the original request, evidence, and confirmed measurements associated with the assessment.
- **Response contract** — Use one shared, versioned JSON schema for both prompts. Require exactly these top-level keys — `verdict`, `spatial_analysis`, `risks_and_constraints`, `missing_information`, and `recommendations`. Validate required fields, nested types, allowed values, and unexpected keys before storing or displaying a result. On failure, preserve user input and offer a retry.
- **Turn 2+** — Match checklist answers to the original items. Send the original context, last validated assessment, and accumulated answers to the re-evaluation prompt. Recompute affected checks and return a complete replacement assessment. Keep unresolved items open. If validation fails, retain the last valid assessment.

## Working rules

- Make small, reversible edits within the requested scope independently. Ask before breaking the response contract, changing upload retention, adding paid services, or making destructive changes.
- Protect the core journey. Defer unrelated refactors, native clients, and speculative features unless explicitly requested.
- Never guess dimensions from photos, unscaled plans, or inaccessible links. Track sources and units, normalize units before comparing, and test clearance calculations in deterministic code. Request missing or conflicting measurements through `missing_information`.
- Preserve `requires_pro_inspection` across turns while the underlying hazard remains. A dimensional fit cannot establish structural, electrical, or plumbing safety. Never present an assessment as professional approval.
- Keep credentials, private room images, floor plans, and identifying details out of Git and public evidence. Use synthetic or redacted fixtures.

## Lifecycle and Codex Evidence Pack

Use the following eight working labels until the competition rubric confirms the intermediate stage names. Match the final pack to the rubric.

| Stage | Evidence to capture |
| --- | --- |
| Understand | User scenario, constraints, and acceptance criteria |
| Plan | Scoped milestone, trade-offs, and deferred work |
| Design | Submission flow, schema decisions, and checklist behavior |
| Build | Focused implementation diff and example input/output |
| Test | Fixture, expected result, actual result, and regression fix |
| Review | Review finding, decision, and follow-up verification |
| Ship | Release commit, live URL or runnable release, and smoke test |
| Automate | Repeatable check, trigger, and recorded run result |

Keep commits small and descriptive. Prefix each subject with its primary stage, for example `[Test] Cover mixed-unit doorway clearance`. Link related commits and checks across stages instead of duplicating evidence.

Maintain the pack in `docs/codex-evidence.md`. For each meaningful Codex session, record the date, stage, goal, actual model and reasoning effort, why each was chosen, what changed, and the human decision. Include commit or diff links, test commands, outcomes, and relevant artifacts. Mark unavailable settings as unknown and unrun checks as unrun. Never invent evidence.

## Run and verify

Use Node.js 24 and npm with the locked dependencies. The prompt checks exercise the fixture contract without calling a model.

| Purpose | Command |
| --- | --- |
| Install locked dependencies | `npm ci` |
| Start the web app | `npm run dev` |
| Check TypeScript | `npm run typecheck` |
| Check both prompts against schema fixtures | `npm run check:prompts` |
| Run unit and integration tests | `npm test` |
| Lint and build for production | `npm run lint && npm run build` |

Before committing code, run the prompt checks, tests, lint, and production build. Inspect the staged diff and run `git diff --cached --check`. Record failures and skipped checks in the pack.

For prompt or schema changes, cover valid and malformed responses, unknown dimensions, mixed units, exact-fit boundaries, partial checklist answers, and persistent inspection flags. Verify that a failed re-evaluation preserves the prior result.

Before submission, confirm the public GitHub repository includes this file, a readable commit history, and evidence for all eight stages. From a clean browser session or fresh release install, submit a sample room, answer a checklist item, and verify the revised verdict and remaining uncertainties. Record the tested live URL or runnable release with setup instructions.
