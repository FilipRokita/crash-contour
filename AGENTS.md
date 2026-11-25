# General Coding Principles

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

# Project Rules

## 1. Language and scope

Reply in the language of the prompt. Code, comments, interface text, tests,
documentation and commits are in English. Make changes only in the private
`FilipRokita/crash-contour` repository. Reference repositories are read-only.

## 2. Architecture

Python owns import, geospatial matching, statistics, PostgreSQL and FastAPI.
Next.js renders API results and manages presentation and interaction.

- `backend/crash_contour/domain/` contains pure Python rules and imports only
  the standard library and its own modules.
- `application/` contains use cases and ports. `infrastructure/` implements the
  file and PostgreSQL adapters. `entrypoints/` wires those adapters to FastAPI
  and the offline CLI.
- The backend dependency direction is `entrypoints → infrastructure →
  application → domain`. CI enforces it with import-linter.
- Keep standard PostgreSQL and HTTP boundaries so the storage host and
  deployment platform can change independently of the domain.
- Regenerate `openapi.json` and `src/lib/api-schema.ts` with
  `npm run api:types` when the API contract changes.

## 3. Data rules

- Keep raw inputs and reports in ignored local paths. Use synthetic fixtures
  for tests. Publish aggregate statistics, geometry and dataset metadata.
- Check historical alignment and assignment quality before changing the
  coverage or exposure rules. Preserve the distinction between missing data
  and zero assigned events.
- Validate an import before activating it. Keep the previous snapshot for
  rollback and verify retries and concurrent writes when changing activation.
- The owner supplies the event-source description. Keep the map attribution
  and the road and traffic data citations with the views that use them.

## 4. Development and documentation

Read [README.md](README.md) and the relevant [docs](docs/) before changing a
workflow. Update them in the same change when the implementation makes them
stale. Keep agent guidance in `AGENTS.md`.

- The Dev Container follows the shared repository convention. Its lifecycle
  scripts provision PostgreSQL and install dependencies on creation. On every
  start, they finish any incomplete setup, start PostgreSQL and apply migrations.
- Use `npm run dev` to start Next.js and FastAPI together. Use
  `npm run data:seed` for the demo and `npm run data:import` for local inputs.
- Run `uv run --locked --group dev pytest` for the backend and the relevant npm checks for the frontend.
  Check desktop and mobile for UI changes. CI also verifies the production
  build, the API contract and the Dev Container.
- The owner connects Vercel. Production pushes to `main` run the deployment
  build and migrations. Keep local imports separate from deployment.

## 5. Secrets

Commit only placeholder configuration. Keep `.env`, database credentials,
raw data, and local scratch folders out of Git. Review `git status` and
`git diff` before staging. Use a read-only database role for the API and a
separate write connection for import and migrations.

## 6. Engineering and commits

Apply SOLID, DRY, KISS and YAGNI at the actual boundaries. Keep the code
readable, the interface accessible, and changes focused. Use Conventional
Commits in English and record verification or remaining limitations at handoff.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
