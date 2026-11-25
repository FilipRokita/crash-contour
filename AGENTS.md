# Working in Crash Contour

## Coding principles

1. Establish assumptions and success criteria before changing behavior. Prefer a straightforward implementation and make meaningful tradeoffs visible.
2. Keep changes focused. Use established framework features, pure domain functions, and a single implementation per business rule.
3. Apply SOLID, KISS, DRY and YAGNI through code that is easy to read and verify. Introduce abstractions for real boundaries and reuse.
4. Check failures, retries and existing data as well as the successful path. Update affected documentation with the implementation.

## Project rules

- Use English for source, comments, tests, UI, documentation and commits.
- Implement changes in this repository. Reference projects are read-only.
- Python owns data acquisition, local parsing, geospatial matching, business rules, PostgreSQL and the FastAPI contract. Next.js renders API results and owns UI state.
- The domain imports only the standard library and itself. Application ports point inward. Infrastructure adapts files and PostgreSQL. HTTP and CLI entry points assemble dependencies. Run `uv run lint-imports`.
- Generate the client contract with `npm run api:types`. Review changes to both OpenAPI and generated types.
- Keep raw inputs, scratch data and credentials local. Commit only configuration examples and synthetic fixtures. Check what is staged before committing.
- Use the Dev Container for the standard setup. Read [README.md](README.md) and the relevant documentation before changing import, environment or deploy behavior.
- Verify the affected layer locally and run the end-to-end flow before handoff. Vercel is configured and operated by the repository owner.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
