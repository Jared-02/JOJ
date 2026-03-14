# Geek OJ Platform

Geek OJ is a self-hosted online judge that supports both classic code problems and GitHub engineering-validation tasks.

## What is implemented through Phase 4

- GitHub OAuth sign-in with persistent user, submission, and completion records
- Filesystem-driven tasks from `content/tasks/*.json` with matching Markdown statements
- `github_check` tasks with config-driven validation against the GitHub API
- `code` tasks backed by Judge0 with visible and hidden test cases
- Dynamic homepage, task detail page, Monaco editor, result panel, and profile page

## Local development

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Required values:

- `NEXTAUTH_SECRET`
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_API_TOKEN` (recommended for reliable commit verification)

Optional Judge0 compatibility toggle:

- `JUDGE0_ENABLE_PER_PROCESS_LIMITS=true` keeps submissions working on common cgroup v2 Docker hosts

### 3. Start infrastructure

```bash
docker compose up -d postgres judge0 judge0-worker judge0_db redis
```

The default `docker-compose.yml` is now isolated for local development, so it does not reuse the production app database volume.
Judge0 now requires both the API container and the worker container; without `judge0-worker`, submissions will remain stuck in queue.

If `docker pull` or `docker compose up` cannot reach Docker Hub while your shell proxy already works, inject the same proxy into the Docker daemon:

```bash
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
./setup-docker-proxy.sh
```

Useful variants:

```bash
./setup-docker-proxy.sh --dry-run
./setup-docker-proxy.sh --remove
```

### 4. Apply database migrations

```bash
npx prisma migrate deploy
npx prisma generate
```

### 5. Start the app

```bash
npm run dev
```

If port `3000` is already occupied by the production app container, stop that container first or use another port for dev.

Open `http://localhost:3000`.

## GitHub OAuth callback

Create a GitHub OAuth App and set the callback URL to:

```text
http://localhost:3000/api/auth/callback/github
```

The app only requests `read:user`; it does not require or store GitHub email addresses.

## Task authoring

Each task is defined by two files in `content/tasks/`:

- `<task-id>.json` stores metadata, type, requirements, and judge config
- `<task-id>.md` stores the Markdown statement rendered on the task page

Supported task types:

- `github_check`
- `code`

## Quality checks

```bash
npm test
npm run build
```

## Production deployment

Use `docker-compose.prod.yml` for production. The production stack exposes only the Next.js app on port `3000`; PostgreSQL plus the Judge0 API/worker stay on the internal Docker network.

Deployment helpers:

```bash
./deploy.sh
./backup.sh
```

See `DEPLOYMENT.md` for operational notes and `PHASE4_CHECKLIST.md` for acceptance steps.
