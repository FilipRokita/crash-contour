# Architecture

Python owns the data pipeline and web API. Next.js renders the contract and manages the explorer controls. The services use the same API paths locally and on the host.

| Layer          | Responsibility                                                         |
| -------------- | ---------------------------------------------------------------------- |
| Domain         | Event matching, annual counts, exposure rates and map color bands      |
| Application    | Aggregation, coverage and storage contracts                            |
| Infrastructure | Local XML/CSV/SHP/GeoJSON adapters, geospatial distance and PostgreSQL |
| Entry points   | FastAPI, OpenAPI export and offline CLI                                |
| Frontend       | Map rendering, accessible road list, URL filters and methodology       |

The map loads a dataset manifest, immutable segment geometry and one year of statistics. Geometry and statistics share a version identifier. A failed update leaves the previous active snapshot untouched. PostgreSQL transactions and advisory locks serialize writes. Two snapshots are retained to support rollback.

The runtime uses standard PostgreSQL and ordinary HTTP. Vercel is an adapter around the same FastAPI application used locally. The API function excludes importer data and geospatial tooling. The browser has no database connection and the frontend does not recalculate domain metrics.
