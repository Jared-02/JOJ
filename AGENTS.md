# AGENTS.md

## Project
- Name: `Geek OJ`
- Goal: a self-hosted online judge for both algorithm problems and GitHub engineering-validation tasks.
- Current scope: implemented through Phase 4 (auth, tasks, judge API, UI, tests, deploy helpers).

## Stack
- Frontend/API: Next.js App Router + React 19 + Tailwind CSS.
- Auth: NextAuth (GitHub OAuth), JWT session strategy.
- Data: PostgreSQL + Prisma.
- Code judging: Judge0 + Redis + Judge0 PostgreSQL.
- Content: filesystem task definitions in `content/tasks/`.
- Tests: Vitest + Testing Library.

## Main Runtime Flow
- Homepage reads task metadata and platform stats from Prisma.
- Task pages load task JSON + Markdown from `content/tasks/`.
- `POST /api/judge` resolves the task on the server and never trusts client task type.
- `github_check` tasks validate commits through the GitHub API.
- `code` tasks send source code to Judge0 and evaluate visible + hidden cases.
- Successful submissions create `Submission`; first success per user/task also creates `TaskCompletion`.

## Important Paths
- `app/page.tsx`: homepage and summary stats.
- `app/tasks/[taskId]/page.tsx`: dynamic task detail page.
- `app/profile/page.tsx`: badges and submission history.
- `app/api/judge/route.ts`: judge gateway.
- `app/api/auth/[...nextauth]/route.ts`: auth route.
- `lib/auth.ts`: shared auth options and session helper.
- `lib/prisma.ts`: Prisma singleton.
- `lib/tasks.ts`: task schemas, loading, and public task shaping.
- `lib/judging.ts`: task-type dispatch.
- `lib/judge0.ts`: Judge0 client.
- `lib/validators/github-validator.ts`: GitHub task validation.
- `prisma/schema.prisma` and `prisma/migrations/`: database schema and migrations.

## Task Authoring Rules
- Each task needs `<task-id>.json` and usually `<task-id>.md` under `content/tasks/`.
- Supported task types: `github_check` and `code`.
- `code` tasks must define `languages`, `defaultLanguage`, `starterCode`, `visibleCases`, and `hiddenCases`.
- `github_check` tasks should keep validation rules in `config`; avoid hardcoding task-specific logic elsewhere.

## Environment Requirements
- Required app envs: `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`.
- Recommended for GitHub validation: `GITHUB_API_TOKEN`.
- Required for code judging: `JUDGE0_API_URL`.
- Production compose also needs `DB_PASSWORD`.

## Local Setup
- Install deps: `npm install`
- Start infra: `docker compose up -d postgres judge0 judge0-worker judge0_db redis`
- Apply DB migrations: `npx prisma migrate deploy`
- Run app: `npm run dev`
- Dev infra is isolated from `docker-compose.prod.yml`; keep port `3000` free for hot reload.

## Verification
- Tests: `npm test`
- Production build: `npm run build`
- Prisma schema check: `npx prisma validate` (with `DATABASE_URL` set)

## Deployment Notes
- Use `docker compose`, not legacy `docker-compose`.
- Use `./deploy.sh` for deploy/update; it rebuilds, waits for DB, and runs migrations.
- For simple restarts, prefer `docker compose -f docker-compose.prod.yml restart`.
- If Docker cannot pull images but shell proxy works, use `./setup-docker-proxy.sh`.

## Editing Expectations
- Keep task logic config-driven when possible.
- Preserve Prisma migration history; do not replace migrations with ad hoc schema-only changes.
- If you add or change task behavior, update tests and docs.
- Prefer minimal, production-safe changes; homepage and profile depend on existing Prisma tables being migrated.
