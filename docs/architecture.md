# Modus Space architecture

**Proposed MVP** · One browser session, one room, one proposal. The [four-week plan](project-plan.md) defines the acceptance criteria. This design keeps the first release runnable as one Node.js process.

## Recommended stack

| Layer | Choice and rationale |
| --- | --- |
| Web and API | Next.js App Router, React, and TypeScript. [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) keep form submissions and server-only code in one project. Use plain CSS modules for the responsive form and results. |
| Analysis | OpenAI Responses API through the server-side TypeScript SDK. Select a model supporting image input and [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs/). Verify both capabilities with a synthetic room before choosing a model for release. |
| Contract | One JSON Schema for both turns. Compile it with [Ajv in draft 2020-12 mode](https://ajv.js.org/json-schema.html) and generate TypeScript types from that file. Disable coercion, defaults, and removal of extra fields so malformed output fails visibly in tests. |
| State | A bounded, expiring in-memory store on a single Node.js instance. This avoids accounts and a database during the demo. Restarts lose sessions. Multiple replicas or stateless hosting would require a shared store with equivalent expiry and access controls. |
| Verification | Vitest for schema fixtures, arithmetic, and turn transitions. Playwright for the browser journey. Run both with lint and a production build in GitHub Actions using a fake model adapter and synthetic files. |

## Proposed web app structure

```text
src/
  app/page.tsx                           Submission, pending, error, and result states
  app/api/assessments/route.ts           POST initial request
  app/api/assessments/[id]/route.ts      GET latest owned assessment
  app/api/assessments/[id]/answers/route.ts
                                         POST answers or corrections
  components/                            Evidence form, verdict, risk banner, checklist
  contracts/assessment.v1.schema.json     Shared response contract
  domain/                                Unit conversion, clearances, checklist and risk rules
  server/                                Session store, upload checks, model adapter, validation
  server/prompts/                        Separate Turn 1 and Turn 2+ instructions
tests/
  fixtures/                              Synthetic inputs and valid and invalid responses
  e2e/                                   Cabinet example and failure recovery
```

The browser holds draft inputs and renders validated results. The server owns the evidence, confirmed facts, answer history, unresolved hazards, revision, and last accepted assessment. Bind an opaque assessment ID to a random session cookie with HttpOnly, SameSite, and Secure in production. Check ownership on every write. Expire idle sessions and delete their files on expiry or reset. Limit upload bytes, decoded image dimensions, session count, and request rate before calling the model.

For the MVP, accept JPEG and PNG photos or floor-plan images. Verify the decoded content and reject unsupported uploads with a field error. Treat text and images as untrusted evidence. Keep product URLs as references without fetching them. Send only necessary evidence to the model, disclose this before upload, and keep secrets, room data, and raw prompts out of logs. App expiry governs local state only. Check provider retention settings before accepting real room data.

## Turn 1 — Initial feasibility

1. Submit `POST /api/assessments` as multipart form data with a required description and optional images, product URLs, and dimensions. Each measurement includes its subject, axis, value, unit, and source.
2. Validate inputs. Preserve original units and source references. Normalize confirmed measurements, compute supported comparisons, and identify unresolved facts. Never extract a real-world scale from an unscaled image.
3. Give the Turn 1 prompt the evidence, computed facts, safety rules, and response contract. Ask for a provisional assessment and specific questions for unresolved facts.
4. Validate structure and domain rules below. Only then save revision 1 and return HTTP 201 with the five-field assessment body. Return the resource URL in `Location` and the revision in `ETag`. Keep metadata outside the schema.

## Turn 2+ — Re-evaluation

1. Post only changed answers to `/api/assessments/{id}/answers` with the previous `ETag` in `If-Match`. For example, send `{"answers":[{"id":"alcove.width","value":125,"unit":"cm"}]}`. Text answers use a string value without a unit.
2. Validate ownership, revision, IDs, answer types, and units. Accept partial answers. Retain resolved IDs for explicit corrections. Reject duplicate or unknown IDs. Contradictory evidence keeps the question open until the user confirms which value supersedes the other.
3. Merge into a candidate copy, recompute affected comparisons, and pass the original request and evidence, last validated assessment, accumulated answers, and updated facts to the Turn 2+ prompt. Request a complete replacement with a short explanation of the change.
4. Validate again and atomically replace the assessment and answers only if the revision still matches. Return HTTP 200 and a new `ETag`. On a stale revision return 412 and reload the latest owned result via `GET /api/assessments/{id}` before resubmitting. Never silently overwrite a newer answer.

For either turn, keep errors outside the assessment body. Show actionable input errors (422), an expired-session restart option (410), or a retry for invalid model output, refusal, or timeout (502/504). Preserve drafts and the last valid result on failure. Prevent duplicate submissions while a request is pending.

## Strict assessment schema v1

The block below is the proposed source for `assessment.v1.schema.json` when scaffolding. Use the same file for both prompts and local validation. Set the Responses API `text.format` to type `json_schema`, name `assessment_v1`, and `strict: true` with this schema. Every property is required. Use empty arrays for absent items and omit comparisons whose inputs are unknown.

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["verdict", "spatial_analysis", "risks_and_constraints", "missing_information", "recommendations"],
  "properties": {
    "verdict": {
      "type": "object",
      "additionalProperties": false,
      "required": ["status", "summary", "requires_pro_inspection"],
      "properties": {
        "status": {"type": "string", "enum": ["feasible", "not_feasible", "needs_information"]},
        "summary": {"type": "string"},
        "requires_pro_inspection": {"type": "boolean"}
      }
    },
    "spatial_analysis": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["axis", "available_mm", "required_mm", "clearance_mm", "source_ids"],
        "properties": {
          "axis": {"type": "string", "enum": ["width", "depth", "height"]},
          "available_mm": {"type": "number"},
          "required_mm": {"type": "number"},
          "clearance_mm": {"type": "number"},
          "source_ids": {"type": "array", "items": {"type": "string"}}
        }
      }
    },
    "risks_and_constraints": {"type": "array", "items": {"type": "string"}},
    "missing_information": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["id", "question", "answer_type"],
        "properties": {
          "id": {"type": "string"},
          "question": {"type": "string"},
          "answer_type": {"type": "string", "enum": ["measurement", "text"]}
        }
      }
    },
    "recommendations": {"type": "array", "items": {"type": "string"}}
  }
}
```

## Domain checks after schema validation

- **Measurements** — Require finite positive dimensions and trace each operand to a confirmed fact via its source ID. Convert using decimal arithmetic. Compute `clearance_mm = available_mm - required_mm` before display rounding. Reject fabricated, missing, or mismatched comparisons. Zero means exact fit with no margin. Disclose unknown installation allowances.
- **Verdict** — A confirmed blocking shortfall yields `not_feasible`. Otherwise unresolved essential facts or hazards yield `needs_information`. Allow `feasible` only when required checks pass. Describe the limits of the assessment in the summary.
- **Safety** — Track inspection hazards independently of the model response. Reject results that drop an unresolved risk or clear `verdict.requires_pro_inspection` while it persists. New dimensions cannot resolve a structural, plumbing, or electrical hazard. Show a professional referral even when a separate shortfall already blocks the proposal.
- **Checklist** — Require nonempty questions, unique stable IDs, and consistent answer types. Preserve unanswered items. Remove a question only after its fact is resolved. If the model response conflicts with these rules, retain the previous state and report a failed assessment.

## Reference test for the release

For the [cabinet demo](project-plan.md#three-turn-demo), use confirmed cabinet dimensions of 1200 × 450 mm. The table describes expected behavior.

| Turn | New evidence | Clearance in mm | Open IDs | Status |
| --- | --- | --- | --- | --- |
| 1 | Unscaled alcove photo | No comparison | `alcove.width`, `alcove.depth` | `needs_information` |
| 2 | Width 125 cm | Width +50 | `alcove.depth` | `needs_information` |
| 3 | Depth 40 cm | Width +50, depth −50 | None | `not_feasible` |

Inject a timeout before Turn 3 succeeds. Verify that revision 2 and the draft depth survive, then retry. Separately test a potentially load-bearing wall across turns and confirm that the inspection flag persists. Record actual outcomes in the [evidence pack](codex-evidence.md).
