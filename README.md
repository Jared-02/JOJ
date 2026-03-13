# Geek OJ Platform

Online Judge platform for GitHub engineering practice tasks.

## Setup

1. Copy environment variables:
```bash
cp .env.example .env
```

2. Configure `.env`:
   - Set `NEXTAUTH_SECRET` (generate with `openssl rand -base64 32`)
   - Add GitHub OAuth credentials
   - Add GitHub API token

3. Start database:
```bash
docker-compose up -d postgres
```

4. Initialize database:
```bash
npx prisma migrate dev --name init
```

5. Run development server:
```bash
npm run dev
```

Visit http://localhost:3000

## GitHub OAuth Setup

1. Go to GitHub Settings → Developer settings → OAuth Apps
2. Create new OAuth App
3. Set Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
4. Copy Client ID and Secret to `.env`

## GitHub API Token

Create a Personal Access Token with `public_repo` scope for commit verification.
