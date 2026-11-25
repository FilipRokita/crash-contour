# Crash Contour

Explore historical crashes and collisions along surveyed national roads in Poland. Select a year, search for a road, and inspect assigned events and traffic measurements by segment.

## Preview

![Countrywide explorer on desktop](docs/images/desktop.png)

[Mobile preview with a selected segment](docs/images/mobile.png)

The map requires WebGL 2. The road list remains available when the map cannot run.

## Stack

| Area              | Technology                                                                |
| ----------------- | ------------------------------------------------------------------------- |
| Backend           | Python 3.13, FastAPI, Pydantic                                            |
| Geospatial import | Shapely, pyproj, PyShp, streaming XML and CSV                             |
| Storage           | PostgreSQL 17, SQLAlchemy, psycopg, Alembic, Neon in production           |
| Frontend          | Next.js App Router, React, TypeScript, Tailwind CSS                       |
| Maps              | MapLibre GL JS, OpenFreeMap                                               |
| Quality           | Ruff, import-linter, pytest, ESLint, Prettier, Playwright, GitHub Actions |
| Tooling           | Node.js 24, npm, uv, VS Code Dev Containers                               |

## Run locally

Copy `.env.example` to `.env` before choosing **Dev Containers: Reopen in Container**. The base image provides Python 3.13 on Debian Trixie and a Dev Containers feature adds Node.js 24. On creation, `setup.sh` provisions PostgreSQL 17 and installs the locked dependencies. On each start, `start.sh` brings PostgreSQL up on port 55432 and applies migrations. If installation fails, rerun `bash .devcontainer/setup.sh` inside the container. Rebuilding the container resets its local databases.

```sh
npm run data:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). If VS Code has not forwarded port 3000, forward it from the **Ports** panel and use the displayed address. The seed contains clearly labeled fictional results. Outside the container, use Node 24, Python 3.13 with uv, and `docker compose up -d --wait db`. Copy `.env.example` to `.env`, run `npm ci` and `uv sync --locked --group dev`, then run `npm run db:migrate` before the commands above.

Use `npm run build` and `npm run start` to preview the production build locally. Both dev and start launch Next.js and FastAPI. The browser uses the same origin for the page and API.

## Import and maintain data

Run the Python importer locally with prepared inputs. Start with a dry run and read the coverage report before publishing:

```sh
npm run data:import -- \
  --events data/events.tar.xz --roads data/roads.shp \
  --traffic data/traffic.csv --errata data/errata.csv \
  --years 2018,2019,2020,2021,2022,2023,2024 \
  --report data/coverage.json --dry-run
```

Remove `--dry-run` to activate the validated aggregates. Use `npm run data:rollback` to restore the previous version and `npm run data:prune` to delete superseded versions. [Input formats, validation and limitations](docs/data.md)

## Configuration and delivery

| Variable                | Usage                                                         |
| ----------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`          | PostgreSQL read connection for FastAPI                        |
| `DATABASE_WRITE_URL`    | Direct writable connection for Alembic and the local importer |
| `CONTACT_EMAIL`         | Optional public contact email                                 |
| `NEXT_PUBLIC_MAP_STYLE` | Optional MapLibre style URL, defaults to OpenFreeMap          |

The owner connects the private repository to Vercel with `main` as the production branch. The repository configuration serves Next.js and FastAPI and applies production migrations before promotion. [Production setup](docs/deployment.md)

## Development

```sh
uv run --group dev ruff check .
uv run --group dev ruff format --check .
uv run --group dev lint-imports
uv run --locked --group dev pytest
npm run lint
npm run format:check
npm run typecheck
npm run build
npm run test:e2e
```

Set `TEST_DATABASE_URL` to an isolated PostgreSQL database and run migrations against it to enable the integration suite. Browser tests use the seeded demo. Install Chromium with `npx playwright install --with-deps chromium` before the first run. Check UI changes on desktop and mobile. [Architecture](docs/architecture.md)
