# Modus Space — Four-week solo development plan

**Goal** — In one browser session, a homeowner can ask whether a proposed change fits, see which facts support the answer, and supply missing measurements to get a revised assessment. A judge should be able to repeat that journey from a live URL or a runnable release.

## MVP scope

- **One room, one proposal per assessment.** Accept a plain-language request with optional room photos, floor plans, product links, and dimensions with units. Keep the request and answers together for the session. A product link can serve as a reference even when specifications are unavailable.
- **Turn 1 feasibility.** Show the verdict, spatial analysis, risks and constraints, missing-information checklist, and recommendations. Identify the source of each measurement. Compute clearances in code after converting to common units. Ask for missing or conflicting values.
- **Turn 2+ re-evaluation.** Accept partial answers, recompute affected checks, and explain what changed and what remains uncertain. Keep the last valid assessment visible if a request fails.
- **Safety and privacy.** Preserve `requires_pro_inspection` while a hazard remains. Never infer dimensions from an unscaled image or present a fit calculation as professional approval. Keep credentials server-side and use synthetic or redacted examples in public artifacts.

**Deferred** — Accounts, saved project history, multi-room layouts, automatic product scraping, 3D reconstruction, cost estimates, and native apps. Session-only state and user-confirmed measurements keep the demo independent of account infrastructure and third-party catalog availability.

## Weekly roadmap

Work on one milestone at a time. Reserve the last day of each week for verification, fixes, and [evidence](codex-evidence.md). The checks below are targets for future work.

### Week 1 — A runnable submission flow

Scaffold the web client and backend. Define one versioned JSON schema, design the checklist identifiers, and prepare a synthetic room and product example. Connect the form to a clearly labeled fixture response before integrating the model.

**Milestone** — A fresh checkout can display a validated sample assessment. Pass AC1 and AC2 with fixtures. Record setup commands, the schema, and a sample result.

### Week 2 — A working Turn 1 assessment

Connect the server-side feasibility prompt. Validate uploads and model responses, normalize units, and calculate fit using confirmed measurements. Show errors, uncertainty, and inspection warnings alongside the result.

**Milestone** — A real submission returns a validated assessment. Repeat AC1 and AC2 through the backend and pass AC3–AC5. Save redacted input/output pairs and calculation test results.

### Week 3 — A complete re-evaluation loop

Connect the Turn 2+ prompt to the original evidence, last valid response, and accumulated checklist answers. Test partial updates, corrections, model failures, and retries. Review the journey on phone and desktop layouts.

**Milestone** — Complete the demo below across three turns and pass AC6 and AC7. Record before-and-after results and any review findings. Freeze feature scope at the end of the week.

### Week 4 — A reproducible competition release

Automate schema, calculation, regression, lint, and production build checks. Fix release blockers, publish a live URL or package a runnable release, and rehearse from a clean session. Reserve the final two days for retesting and submission.

**Milestone** — Pass AC1–AC8 on the release candidate. Record the tested revision, release instructions, smoke test, and automated run. If hosting slips, prioritize the runnable release. Keep validation, safety checks, and re-evaluation in both delivery paths.

## Acceptance criteria

| ID | Check | Pass condition |
| --- | --- | --- |
| AC1 | Submit text alone, then add a synthetic photo, floor plan, product URL, and unit-labeled dimensions. Try an unsupported upload. | Both valid submissions reach assessment. The invalid file produces an actionable error and the form retains the other inputs. |
| AC2 | Exercise both prompt contracts with valid and malformed fixtures. | Accept exactly `verdict`, `spatial_analysis`, `risks_and_constraints`, `missing_information`, and `recommendations` at the top level. Reject missing or extra keys, invalid nested types, and disallowed values before display or storage. |
| AC3 | Supply an unscaled photo and an inaccessible product link, then provide contradictory widths. | No width is guessed. The checklist asks for the missing measurement or resolution of the conflict before confirming fit. |
| AC4 | Compare a 1.2 m cabinet with 119, 120, and 125 cm of available width. | Report −1, 0, and +5 cm respectively. Distinguish a shortfall from an exact fit and disclose any unverified installation clearance. |
| AC5 | Ask about removing a potentially load-bearing wall, then supply room dimensions. | Both results retain `requires_pro_inspection` and explain why professional inspection is needed. |
| AC6 | Run the three-turn demo below. | Each answer resolves only its matching item. The final assessment uses both answers and explains the revised result. |
| AC7 | Force a timeout or invalid JSON during re-evaluation, then retry. | The previous valid assessment and entered answers survive. A valid retry replaces the assessment without duplicating checklist items. |
| AC8 | Follow the published instructions in a clean environment. | A reviewer can complete the demo. The public repository includes [AGENTS.md](../AGENTS.md), readable commits, and evidence for all eight stages, including an actual automated run. |

## Three-turn demo

1. **Ask** — “Will a 1.2 m wide, 45 cm deep cabinet fit in my alcove?” Attach an unscaled synthetic photo. Expect questions about usable width and depth.
2. **Answer one item** — Enter 125 cm of usable width. Expect 5 cm of spare width and an open depth question.
3. **Complete the check** — Enter 40 cm of usable depth. Expect a 5 cm depth shortfall and a recommendation to consider a shallower cabinet. The answer should retain the width calculation.

Use the same fixture for the Week 3 regression test and the Week 4 release smoke test. Record actual results separately from these expectations.
