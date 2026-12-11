# Modus Space

A Week 1 room-fit demo built with Next.js App Router and TypeScript. Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and choose **View sample assessment**. The [example request](src/lib/fixtures/request.json) compares a 330 cm sectional with a 4.2 m wall. Expect 900 mm of spare width and questions about doorway width and chaise position.

Every valid submission returns the same [synthetic result](src/lib/fixtures/sectional.json). Use sample data only. The form posts JSON to `/api/evaluate` with a required `goal` and optional `dimensions` and `notes` strings. No uploads, model calls, database, authentication or saved history are enabled. Checklist answers are planned for Week 3.

## Verification

Run `npm run typecheck`, `npm run check:prompts`, `npm test`, `npm run lint` and `npm run build`. Use `npm start` to serve a production build.

Both turns share [assessment v1](src/lib/schema/assessment.v1.schema.json). Run `npm run schema:types` after editing the schema and review the generated type diff. Ajv checks the response on the server and before display. The [turn checks](src/server/prompts/index.ts) exercise fixture outputs without a model.

See the [project plan](docs/project-plan.md), [architecture](docs/architecture.md) and [evidence pack](docs/codex-evidence.md).
