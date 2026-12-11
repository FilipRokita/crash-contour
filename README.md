# Crash Contour - road safety map of Poland

<p align="center">
  <img src="docs/images/brand-tile.png" alt="Crash Contour logo" width="416">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python_3.13-161a21?logo=python&amp;logoColor=3dd6c6" alt="Python 3.13">
  <img src="https://img.shields.io/badge/FastAPI-161a21?logo=fastapi&amp;logoColor=3dd6c6" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL_17-161a21?logo=postgresql&amp;logoColor=3dd6c6" alt="PostgreSQL 17">
  <img src="https://img.shields.io/badge/SQLAlchemy-161a21?logo=sqlalchemy&amp;logoColor=3dd6c6" alt="SQLAlchemy">
  <img src="https://img.shields.io/badge/Next.js_16-161a21?logo=nextdotjs&amp;logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React_19-161a21?logo=react&amp;logoColor=3dd6c6" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-161a21?logo=typescript&amp;logoColor=3dd6c6" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-161a21?logo=tailwindcss&amp;logoColor=3dd6c6" alt="Tailwind CSS">
</p>

---

<p align="center">
  <a href="https://crashcontour.filrok.com"><img src="https://img.shields.io/badge/Live_demo-crashcontour.filrok.com-3dd6c6?style=for-the-badge&amp;labelColor=161a21" alt="Open the live demo at crashcontour.filrok.com"></a>
  <br>
  <em>The public deployment is a demo and may be taken offline at any time.</em>
</p>

---

<p align="center">
  <img src="docs/images/showcase.png" alt="Crash Contour on desktop with the road ranking, and a selected A4 segment with yearly counts on mobile" width="960">
</p>

---

**Crash Contour** is an interactive road safety map for Poland. Choose a year, or all years together, and switch between crashes, collisions and both to see where events were recorded along the surveyed national road network. A ranking lists the roads with the most events, or the most per kilometre, and opens into the segments of a road.

Search for a road such as **A4** and open a segment to see its length, event counts, the split between crashes and collisions, the count for every year and average daily traffic. Copy the URL to share the same year, filter and selected segment.

## 📖 Table of contents

1. [🧱 Stack](#-stack)
2. [🔧 How it's built](#-how-its-built)
3. [💻 Run locally](#-run-locally)
4. [🚀 Run on a host](#-run-on-a-host)
5. [🌐 Live demo infrastructure](#-live-demo-infrastructure)
6. [📚 Documentation](#-documentation)

## 🧱 Stack

Crash Contour combines a Python backend, a Next.js frontend and PostgreSQL storage.

| Layer          | Stack                                                                           |
| :------------- | :------------------------------------------------------------------------------ |
| Web            | Next.js App Router, React, TypeScript, Tailwind CSS                             |
| Map            | MapLibre GL JS, OpenFreeMap                                                     |
| API and import | Python 3.13, FastAPI, Pydantic, Shapely, pyproj, PyShp                          |
| Storage        | PostgreSQL 17, SQLAlchemy, psycopg, Alembic                                     |
| Checks         | Ruff, mypy, import-linter, pytest, ESLint, Prettier, Playwright, GitHub Actions |
| Tooling        | Node.js 24, npm, uv, Dev Containers                                             |

## 🔧 How it's built

Python matches events to road segments and computes statistics. FastAPI serves the results, and Next.js displays them on the map.

```mermaid
flowchart LR
    subgraph Offline["Offline import"]
        direction TB
        Events["Event records"] --> Import["Python importer"]
        Roads["Road geometry and traffic"] --> Import
        Import --> Match["Match events and compute counts"]
    end

    DB[("PostgreSQL<br/>Versioned datasets")]

    subgraph Online["Web application"]
        direction TB
        API["FastAPI"]
        Web["Next.js and MapLibre"]
        API -->|Manifest, geometry, annual counts and segment history| Web
        API -.->|OpenAPI| Types["Generated TypeScript types"]
        Types -.-> Web
    end

    Match -->|Publish snapshot| DB
    DB --> API
    Tiles["OpenFreeMap"] -->|Basemap| Web
```

- **Hexagonal architecture.** The Python domain holds the matching and statistics rules. Application ports let file and PostgreSQL adapters supply data. CI checks the layer boundaries with import-linter.
- **SOLID, DRY, KISS and YAGNI.** Each layer has a clear responsibility. Matching and aggregation live in the backend, and the app uses standard HTTP and PostgreSQL without extra services for those jobs.
- **Versioned imports.** Road geometry and annual statistics share a dataset version. The previous version stays available for rollback.
- **One API contract.** FastAPI generates OpenAPI, the frontend derives its TypeScript types from it, and CI checks both files.

See the [architecture guide](docs/architecture.md) and the [matching and import guide](docs/data.md) for implementation details.

## 💻 Run locally

Use Docker and VS Code with the Dev Containers extension.

1. **Create the environment file.** The example values work locally.

   ```sh
   cp .env.example .env
   ```

2. **Open the project in the container.** Run **Dev Containers: Reopen in Container** in VS Code. The first setup installs Node 24 and the locked dependencies. Each start brings PostgreSQL up and applies migrations.
3. **Load a dataset.** Choose one option for a fresh database. If your local database already has a dataset, skip this step.

   - **Fictional demo.** Run `npm run data:seed` for a quick look at the app.
   - **Your own test data or official data.** Prepare the inputs and run `npm run data:import` as shown in the [data import guide](docs/data.md#import-a-dataset).

4. **Start Next.js and FastAPI.**

   ```sh
   npm run dev
   ```

Open [localhost:3000](http://localhost:3000). If needed, forward port 3000 from the **Ports** panel in VS Code.

## 🚀 Run on a host

You need a PostgreSQL database and a host that can run Next.js and FastAPI under the same public URL.

1. **Set up PostgreSQL.** Create a database with a read-only role for the API and a separate writable role for migrations and imports. Keep both connection strings.
2. **Create a project on your host.** Connect this repository and configure the host to serve Next.js and route `/api` requests to FastAPI.
3. **Set the production environment variables on your host.**

   | Variable                | Usage                                                                      |
   | :---------------------- | :------------------------------------------------------------------------- |
   | `DATABASE_URL`          | Read-only PostgreSQL connection for FastAPI                                |
   | `DATABASE_WRITE_URL`    | Direct writable PostgreSQL connection for Alembic and the offline importer |
   | `CONTACT_EMAIL`         | Optional public contact email                                              |
   | `NEXT_PUBLIC_MAP_STYLE` | Optional MapLibre style URL, defaults to OpenFreeMap                       |

4. **Deploy.** Configure the deployment to apply pending Alembic migrations before release.
5. **Import your first dataset (required).** After migrations finish, set `DATABASE_WRITE_URL` locally to the direct production connection. Use the [data guide](docs/data.md) to prepare official data and import it from your local checkout. The map needs an active dataset to display road segments and crash statistics.

For the included Vercel setup, see the [deployment guide](docs/deployment.md). It covers automatic deployments and migrations from `main`, database permissions and post-deploy checks.

## 🌐 Live demo infrastructure

The public demo at [crashcontour.filrok.com](https://crashcontour.filrok.com) is a hosted, read-only instance of Crash Contour.

| Component         | Provider                                               | Role                                                                    |
| :---------------- | :----------------------------------------------------- | :---------------------------------------------------------------------- |
| Application       | [Vercel](https://vercel.com/)                          | Next.js and FastAPI hosting, with migrations during production builds   |
| Database          | [Neon](https://neon.com/)                              | PostgreSQL for road geometry, dataset versions and aggregate statistics |
| DNS               | [Cloudflare](https://www.cloudflare.com/)              | DNS for the custom domain `crashcontour.filrok.com`                     |
| Repository and CI | [GitHub](https://github.com/FilipRokita/crash-contour) | Source code, GitHub Actions, and the `main` branch Vercel deploys       |

## 📚 Documentation

These guides cover the architecture, data import, local development and deployment.

| Guide                                                 | What it covers                                              |
| :---------------------------------------------------- | :---------------------------------------------------------- |
| [Architecture](docs/architecture.md)                  | Backend layers, API contract, dataset versions and rollback |
| [Data import and interpretation](docs/data.md)        | Input files, import steps, and matching rules               |
| [Deployment](docs/deployment.md)                      | Vercel, environment variables and database permissions      |
| [Development](docs/development.md)                    | Alternate local setup, troubleshooting and tests            |
| [Third-party notices](public/third-party-notices.txt) | Notices for bundled libraries                               |
| [AGENTS.md](AGENTS.md)                                | Instructions for coding agents                              |
