# Modus Space

A multi-turn room-fit assistant built with Next.js App Router and TypeScript. Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

With no API key, open [localhost:3000](http://localhost:3000) and choose **View sample assessment**. The [example request](src/lib/fixtures/request.json) compares a 330 cm sectional with a 4.2 m wall. Expect 900 mm of spare width and questions about doorway width and chaise position.

## Run with Docker

With Docker Compose v2 running, use the repository root and leave port 3000 free.

```sh
docker compose up --build
```

Open [localhost:3000](http://localhost:3000). With no key, choose **View sample assessment** for the fixture demo. For live mode, export `OPENAI_API_KEY` in your shell or set it in an untracked `.env` beside `docker-compose.yml`, then run the same command. Compose passes the key at runtime and does not automatically read `.env.local`. Confirm **AI assessment** before submitting. Live calls may incur charges.

Port 3000 is published on all host interfaces. Use a trusted network and keep the demo private. Stop with Ctrl+C and run `docker compose down` to remove the container.

## Week 4 runnable release

Unpack the source archive in a new directory. From the directory containing `package-lock.json`, use Node.js 24 and npm. Dependency installation needs network access or a populated npm cache. No environment file or API key is required.

```sh
npm ci
npm run build
FIXTURE_MODE=true npm start -- --hostname 127.0.0.1 --port 3000
```

In PowerShell, use `$env:FIXTURE_MODE="true"` before running `npm start -- --hostname 127.0.0.1 --port 3000`. Open [the local app](http://127.0.0.1:3000) in a private window. Follow the cabinet demo below, using **View sample assessment** after editing the form. Expect **More information needed** until the depth answer changes the verdict to **Not feasible**. The recommendation should suggest a shallower cabinet. Installation and delivery still need checking. Stop the server with Ctrl+C.

This release demonstrates two fixed examples. Use the exact cabinet question below to select that fixture. Other goals select the sectional sample. Fixture mode does not interpret arbitrary room descriptions or images. See [Verification](#verification) for the automated smoke test.

## Re-evaluate a fit

Answer one or more questions and choose **Re-evaluate**. For the sectional, try an 80 cm doorway, then select a chaise side and enter 85 cm for the largest package. The sample reports a 50 mm shortfall. Expand **Review or correct answers** to revise a measurement.

For the three-turn cabinet demo, replace the goal with “Will a 1.2 m wide, 45 cm deep cabinet fit in my alcove?” and clear the other text fields. Enter 125 cm for width and leave depth blank. Turn 2 shows 50 mm spare. Enter 40 cm for depth. Turn 3 retains the width and shows a 50 mm depth shortfall.

The current page holds the original submission, files, last valid assessment and answers. Re-evaluation resends that snapshot including images. Submit the room form again to start a new check. Reloading clears the session.

## Live assessments

Set `OPENAI_API_KEY` in an untracked `.env.local` (see [.env.example](.env.example)) and restart the server. Optionally set `OPENAI_MODEL` to a Responses model supporting image input and strict Structured Outputs. The default is `gpt-5-mini`. Confirm **AI assessment** before choosing **Check fit**. Live calls may incur API charges. Use synthetic data and keep this unauthenticated demo local.

The form posts multipart data to `/api/evaluate` with required `goal` and optional `dimensions` and `notes` strings (2,000 characters each). Text-only JSON requests are also accepted. Live mode sends text and any validated images to OpenAI with `store: false`. Links are references only. Write each measurement with a unit, e.g. “125 cm wide opening” and “1.2 m wide cabinet”. The server recognizes m, cm and mm in whole-millimetre increments, checks cited values and verifies subtraction. The model interprets which measurements apply. This is preliminary guidance, never professional approval.

A blank or missing key or `FIXTURE_MODE=true` selects the [sectional sample](src/lib/fixtures/sectional.json) unless the goal matches the cabinet example above. Demo results describe only these synthetic examples. The response header `X-Assessment-Source` identifies `fixture` or `openai`. Live failures return 502 or 504 and allow retry with the draft intact.

Follow-ups use the same endpoint. Send JSON with `originalInputs` (the original text fields), `previousAssessment` (complete v1), `turn` (integer starting at 2) and `userAnswers` (an accumulated array such as `[{"id":"entry.width","value":"80 cm"}]`). Include the original `question` and `answer_type` alongside each resolved answer on subsequent turns. For images, send this JSON in the multipart `evaluation` field alongside the original files. The server validates the envelope and treats browser-provided history as untrusted context. It does not persist or authenticate session history.

## Optional room images

Attach one room photo (`roomPhoto`) and one floor plan (`floorPlan`) as JPEG or PNG images. Each file can be up to 5 MiB, 20 megapixels and 8,192 pixels per side. Export PDF plans as PNG first. Before submitting, remove faces, addresses and other private details. Include confirmed dimensions in the text fields. Images supply layout context only.

Both modes validate the request size, field names, file types, signatures, dimensions and decoded pixels. Invalid submissions return 422. Correct or remove the indicated file and retry with the rest of the form intact. The server processes uploads in memory without saving files. It applies orientation, strips metadata and re-encodes images as JPEG at up to 2,048 pixels on the longest side. Only live mode forwards these images to OpenAI, without original filenames. Demo mode keeps validated images local to the app server.

## Verification

Run `npm run typecheck`, `npm run check:prompts`, `npm test`, `npm run lint` and `npm run build`. Use `npm start` to serve a production build.

To repeat the [CI browser checks](.github/workflows/ci.yml) from a fresh checkout with Node.js 24, run

```sh
npm ci
npx playwright install --only-shell chromium
npm run build
npm run test:e2e
```

On Linux, add `--with-deps` to the browser install command if system libraries are missing. Playwright starts and stops its own production server on `127.0.0.1:3262`. Leave that port free. It forces fixture mode and clears the server API key. Rebuild after app changes. Every push and pull request runs the checks above and the [browser journeys](tests/e2e/assessment.e2e.ts).

Both turns share [assessment v1](src/lib/schema/assessment.v1.schema.json). Run `npm run schema:types` after editing the schema and review the generated type diff. Ajv checks the response on the server and before display. The [turn checks](src/server/prompts/index.ts) exercise fixture outputs without a model.

See the [project plan](docs/project-plan.md), [architecture](docs/architecture.md) and [evidence pack](docs/codex-evidence.md).
