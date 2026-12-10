# Development

The [README](../README.md#-run-locally) covers the standard Dev Container setup.

## Run outside the container

Use Node.js 24, Python 3.13, uv and Docker. From the repository root:

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
uv sync --locked --group dev
npm run db:migrate
npm run data:seed
npm run dev
```

Skip the demo seed if you already have a dataset. Open [localhost:3000](http://localhost:3000).

## Troubleshooting

After a failed installation, rerun `bash .devcontainer/setup.sh` inside the container. PostgreSQL uses port 55432. Rebuilding the Dev Container resets its local databases.

The map requires WebGL 2. The road list remains available when the map cannot run.

## Checks

```sh
uv run --group dev ruff check .
uv run --group dev ruff format --check .
uv run --group dev lint-imports
uv run --locked --group dev pytest
npm run lint
npm run format:check
npm run typecheck
npm run test:unit
npm run build
npm run test:e2e
```

Set `TEST_DATABASE_URL` to an isolated PostgreSQL database and migrate it for integration tests. Browser tests use the seeded demo and a production build. Install Chromium once with `npx playwright install --with-deps chromium` and check UI changes on desktop and mobile.
