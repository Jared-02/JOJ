# Phase 4 Acceptance Checklist

Run this checklist before calling the Phase 4 scope complete.

## Infrastructure

- [ ] `docker compose up -d postgres judge0 judge0-worker judge0_db redis` starts successfully
- [ ] `npx prisma migrate deploy` completes without errors
- [ ] `npm run build` passes
- [ ] `npm test` passes

## Auth and persistence

- [ ] GitHub sign-in creates or updates the user row in PostgreSQL
- [ ] Profile page loads with avatar, completions, and recent submissions

## GitHub engineering task

- [ ] A valid local-signed commit URL returns `AC`
- [ ] A bad commit URL returns a helpful validation error
- [ ] Re-submitting an already accepted task keeps submission history without duplicating completion badges

## Code task

- [ ] Monaco editor loads on the task page
- [ ] A correct solution to `sum-two-integers-01` returns `AC`
- [ ] A wrong solution returns a failed test-case summary
- [ ] Compile/runtime failures surface readable feedback in the result panel

## Frontend

- [ ] Homepage lists tasks from filesystem content instead of hardcoded data
- [ ] Task pages render Markdown statements correctly
- [ ] Mobile layout works for homepage, task page, and profile page
