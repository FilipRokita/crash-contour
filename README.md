<h1 align="center">Crash Contour</h1>

<p align="center">
  Explore crashes and collisions along surveyed national roads in Poland.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-171623?logo=nextdotjs&amp;logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/Python_3.13-171623?logo=python&amp;logoColor=b4a2ff" alt="Python 3.13">
  <img src="https://img.shields.io/badge/FastAPI-171623?logo=fastapi&amp;logoColor=b4a2ff" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL_17-171623?logo=postgresql&amp;logoColor=b4a2ff" alt="PostgreSQL 17">
  <img src="https://img.shields.io/badge/MapLibre_GL_JS-171623?logo=maplibre&amp;logoColor=b4a2ff" alt="MapLibre GL JS">
</p>

<p align="center">
  <a href="#-run-locally">Run locally</a> ·
  <a href="#-data-and-limits">Data</a> ·
  <a href="#-documentation">Documentation</a>
</p>

<p align="center">
  <img src="docs/images/showcase.png" alt="Crash Contour showing surveyed roads across Poland on desktop and a selected A4 segment on mobile" width="960">
  <br>
  <strong>2018–2024</strong>&emsp;<strong>2,290 mapped segments</strong>&emsp;<strong>173,248 assigned events</strong>
  <br>
  <sub>Figures from the verified local import. Full-size views: <a href="docs/images/desktop.png">desktop</a> · <a href="docs/images/mobile.png">mobile</a>.</sub>
</p>

## 📖 Table of contents

1. [🧭 What you can explore](#-what-you-can-explore)
2. [📊 Data and limits](#-data-and-limits)
3. [🧱 How it works](#-how-it-works)
4. [💻 Run locally](#-run-locally)
5. [🚀 Run on a host](#-run-on-a-host)
6. [🌐 Live demo infrastructure](#-live-demo-infrastructure)
7. [🧪 Development](#-development)
8. [📚 Documentation](#-documentation)

## 🧭 What you can explore

- **Browse by year and event type.** Switch between crashes and collisions and see where they were assigned across the surveyed network.
- **Look up a road.** Search by number, pick a segment, and see its event counts, length and reference traffic.
- **Share a view.** The URL keeps the selected year, event type, road filter and segment.

The map requires WebGL 2. The road list remains available when the map cannot run.

## 📊 Data and limits

Crash Contour assigns historical events to the **GPR 2020/21 reference network**. The 2018–2024 import matched events on 1,706 of the 2,290 mapped segments. Grey roads and dashes indicate unavailable counts. A zero is shown only when coverage for that segment and year has been verified.

See [Data import and interpretation](docs/data.md) for input formats, matching rules, coverage and the verified totals by year.

<details>
<summary>Import real data</summary>

Start with a dry run against prepared input files:

```sh
npm run data:import -- \
  --events data/events.tar.xz --roads data/roads.shp \
  --traffic data/traffic.csv --errata data/errata.csv \
  --years 2018,2019,2020,2021,2022,2023,2024 \
  --report data/coverage.json --dry-run
```

Review the report, then rerun without `--dry-run` to activate the validated aggregates. Use `npm run data:rollback` to restore the previous version or `npm run data:prune` to delete archived versions.

</details>

## 🧱 How it works

```mermaid
flowchart LR
    Inputs["Events and GPR survey"] --> Import["Python importer"]
    Import --> DB[("PostgreSQL")]
    DB --> API["FastAPI"]
    API --> Web["Next.js and MapLibre"]
```

Python matches events and computes statistics. FastAPI serves the active dataset, and Next.js combines the road geometry and annual statistics on the map. OpenAPI keeps the Python and TypeScript contracts in sync.

| Layer          | Stack                                                                           |
| :------------- | :------------------------------------------------------------------------------ |
| Web            | Next.js App Router, React, TypeScript, Tailwind CSS                             |
| Map            | MapLibre GL JS, OpenFreeMap                                                     |
| API and import | Python 3.13, FastAPI, Pydantic, Shapely, pyproj, PyShp                          |
| Storage        | PostgreSQL 17, SQLAlchemy, psycopg, Alembic                                     |
| Checks         | Ruff, mypy, import-linter, pytest, ESLint, Prettier, Playwright, GitHub Actions |

## 💻 Run locally

Use Docker and VS Code with the Dev Containers extension.

1. **Create the environment file.** The example values work locally.

   ```sh
   cp .env.example .env
   ```

2. **Open the project in the container.** Run **Dev Containers: Reopen in Container** in VS Code. The first setup installs Node 24 and the locked dependencies. Each start brings PostgreSQL up and applies migrations.
3. **Try the app.** Seed a fresh local database with the fictional demo, then start Next.js and FastAPI.

   ```sh
   npm run data:seed
   npm run dev
   ```

Open [localhost:3000](http://localhost:3000). If needed, forward port 3000 from the **Ports** panel in VS Code. Skip the demo seed if you already have a dataset you want to use.

<details>
<summary>Run outside the container</summary>

Use Node 24, Python 3.13, uv and Docker. From the repository root:

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
uv sync --locked --group dev
npm run db:migrate
npm run data:seed
npm run dev
```

</details>

<details>
<summary>Dev Container setup and troubleshooting</summary>

`setup.sh` provisions PostgreSQL 17 and installs the locked dependencies when the container is created. At startup, `start.sh` starts PostgreSQL on port 55432 and applies migrations. After a failed installation, rerun `bash .devcontainer/setup.sh` inside the container. Rebuilding the container resets its local databases.

</details>

## 🚀 Run on a host

1. **Create a PostgreSQL database.** Create a Neon project and prepare a read-only login for the API and a direct connection with write access for migrations and imports.
2. **Connect Vercel to GitHub.** Import this repository, keep the Next.js preset, and set `main` as the production branch. Enable **Automatically expose System Environment Variables** in Vercel so the build can identify a production deployment from `main`.
3. **Set the Production variables in Vercel.**

   | Variable                | Usage                                                                      |
   | :---------------------- | :------------------------------------------------------------------------- |
   | `DATABASE_URL`          | Read-only PostgreSQL connection for FastAPI                                |
   | `DATABASE_WRITE_URL`    | Direct writable PostgreSQL connection for Alembic and the offline importer |
   | `CONTACT_EMAIL`         | Optional public contact email                                              |
   | `NEXT_PUBLIC_MAP_STYLE` | Optional MapLibre style URL, defaults to OpenFreeMap                       |

4. **Deploy and load data.** The production build runs pending migrations. After the schema is ready, run the import locally with `DATABASE_WRITE_URL` set to the direct Neon connection. Start with the dry run under [Data and limits](#-data-and-limits).
5. **Check the deployment.** Open `/api/health`, `/api/dataset`, and the map. If you want a custom domain, add it in Vercel and add the DNS records Vercel shows in Cloudflare.

See the [deployment guide](docs/deployment.md) for database permissions and preview environments.

## 🌐 Live demo infrastructure

The live demo is planned.

| Component         | Provider                                               | Role                                                                    |
| :---------------- | :----------------------------------------------------- | :---------------------------------------------------------------------- |
| Application       | [Vercel](https://vercel.com/)                          | Next.js and FastAPI hosting, with migrations during production builds   |
| Database          | [Neon](https://neon.com/)                              | PostgreSQL for road geometry, dataset versions and aggregate statistics |
| DNS               | [Cloudflare](https://www.cloudflare.com/)              | DNS for the optional custom domain                                      |
| Repository and CI | [GitHub](https://github.com/FilipRokita/crash-contour) | Source code, GitHub Actions, and the `main` branch Vercel deploys       |

## 🧪 Development

<details>
<summary>Checks and browser tests</summary>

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

Set `TEST_DATABASE_URL` to an isolated PostgreSQL database and migrate it to enable integration tests. Browser tests use the seeded demo. Install Chromium once with `npx playwright install --with-deps chromium`, and check UI changes on desktop and mobile.

</details>

<details>
<summary>Preview a production build locally</summary>

Run `npm run build` and `npm run start` after preparing the local database. Both `npm run dev` and `npm run start` serve the web app and FastAPI from the same origin.

</details>

## 📚 Documentation

| Guide                                          | What it covers                                              |
| :--------------------------------------------- | :---------------------------------------------------------- |
| [Architecture](docs/architecture.md)           | Backend layers, API contract, dataset versions and rollback |
| [Data import and interpretation](docs/data.md) | Input files, event matching, coverage and verified results  |
| [Deployment](docs/deployment.md)               | Vercel, environment variables and database permissions      |
