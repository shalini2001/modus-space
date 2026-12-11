# Modus Space

A Turn 1 room-fit assistant built with Next.js App Router and TypeScript. Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

With no API key, open [localhost:3000](http://localhost:3000) and choose **View sample assessment**. The [example request](src/lib/fixtures/request.json) compares a 330 cm sectional with a 4.2 m wall. Expect 900 mm of spare width and questions about doorway width and chaise position.

## Live Turn 1

Set `OPENAI_API_KEY` in an untracked `.env.local` (see [.env.example](.env.example)) and restart the server. Optionally set `OPENAI_MODEL` to a Responses model supporting image input and strict Structured Outputs. The default is `gpt-5-mini`. Confirm **AI assessment** before choosing **Check fit**. Live calls may incur API charges. Use synthetic data and keep this unauthenticated demo local.

The form posts multipart data to `/api/evaluate` with required `goal` and optional `dimensions` and `notes` strings (2,000 characters each). Text-only JSON requests are also accepted. Live mode sends text and any validated images to OpenAI with `store: false`. Links are references only. Write each measurement with a unit, e.g. “125 cm wide opening” and “1.2 m wide cabinet”. The server recognizes m, cm and mm in whole-millimetre increments, checks cited values and verifies subtraction. The model interprets which measurements apply. This is preliminary guidance, never professional approval.

A missing or blank key selects the fixed [synthetic result](src/lib/fixtures/sectional.json) for every valid request. The response header `X-Assessment-Source` identifies `fixture` or `openai`. Live failures return 502 or 504 and allow retry with the draft intact. Saved history and checklist answers are not enabled.

## Optional room images

Attach one room photo (`roomPhoto`) and one floor plan (`floorPlan`) as JPEG or PNG images. Each file can be up to 5 MiB, 20 megapixels and 8,192 pixels per side. Export PDF plans as PNG first. Before submitting, remove faces, addresses and other private details. Include confirmed dimensions in the text fields. Images supply layout context only.

Both modes validate the request size, field names, file types, signatures, dimensions and decoded pixels. Invalid submissions return 422. Correct or remove the indicated file and retry with the rest of the form intact. The server processes uploads in memory without saving files. It applies orientation, strips metadata and re-encodes images as JPEG at up to 2,048 pixels on the longest side. Only live mode forwards these images to OpenAI, without original filenames. Demo mode always shows the fixed sample after validation.

## Verification

Run `npm run typecheck`, `npm run check:prompts`, `npm test`, `npm run lint` and `npm run build`. Use `npm start` to serve a production build.

Both turns share [assessment v1](src/lib/schema/assessment.v1.schema.json). Run `npm run schema:types` after editing the schema and review the generated type diff. Ajv checks the response on the server and before display. The [turn checks](src/server/prompts/index.ts) exercise fixture outputs without a model.

See the [project plan](docs/project-plan.md), [architecture](docs/architecture.md) and [evidence pack](docs/codex-evidence.md).
