# Architecture

Python owns the data pipeline and web API. Next.js renders the contract and manages the explorer controls. The services use the same API paths locally and on the host.

## Layers

| Layer          | Responsibility                                                         |
| -------------- | ---------------------------------------------------------------------- |
| Domain         | Event matching, annual counts, exposure rates and map color bands      |
| Application    | Aggregation, coverage and storage contracts                            |
| Infrastructure | Local XML/CSV/SHP/GeoJSON adapters, geospatial distance and PostgreSQL |
| Entry points   | FastAPI, OpenAPI export and offline CLI                                |
| Frontend       | Map rendering, accessible road list, URL filters and methodology       |

Backend dependencies point inward. The domain uses only the Python standard library and its own modules. CI checks the layer boundaries with import-linter.

```mermaid
flowchart LR
    EntryPoints["Entry points"] --> Infrastructure["Infrastructure"]
    Infrastructure --> Application["Application"]
    Application --> Domain["Domain"]
```

## API contract

After changing the API contract, run `npm run api:types` to regenerate `openapi.json` and `src/lib/api-schema.ts`. CI checks that both files are up to date.

Annual counts are `null` when no reliable count exists: an unverified segment and year with no assigned events. Zero means a verified count. The API decides this once and the frontend only displays it.

The all-years view comes from `/api/datasets/{dataset}/summary`. It sums each segment over its reliable years only and reports `years_counted`. A segment with no reliable year is `null`. Colours use the yearly average (the total divided by `years_counted`, rounded up) so each band means the same as in a single year. Each view has its own bands, tuned to the yearly average per segment over the segments with a reliable count (2018 to 2024): all events 1–5, 6–11, 12–20, 21–40, 41+; crashes 1, 2, 3, 4–5, 6+ (most segments see one to three a year); collisions 1–5, 6–10, 11–20, 21–35, 36+. Zero is a separate slate band, and "no reliable count" is a lighter grey that the map draws dashed. Bands live in `domain/models.py`.

`GET /api/datasets/{dataset}/segments/{segment}/history` returns one segment's counts per year (`null` where the count is not reliable), for the per-year bars in the segment card.

The road ranking is computed in the browser from the statistics already loaded, in `src/lib/ranking.ts` (pure functions with unit tests). Total sums the reliable counts, Per km divides the yearly count by the length of the reliable segments, and segments under 2 km are not ranked per km. On a phone the results panel is a bottom sheet, on a desktop a card, from one set of components and CSS.

## Dataset versions and rollback

The map loads a dataset manifest, immutable segment geometry and one year of statistics, or the all-years summary. Geometry and statistics share a version identifier. A failed update leaves the previous active snapshot untouched. PostgreSQL transactions and advisory locks serialize writes. Two snapshots are retained to support rollback.

Statistics responses are cached as immutable per snapshot, and they include derived colours and rates. After changing the colour bands or the rate formula, import a new snapshot so caches do not serve old values.

## Runtime

The runtime uses standard PostgreSQL and ordinary HTTP. Vercel is an adapter around the same FastAPI application used locally. The API function excludes importer data and geospatial tooling. The browser receives the computed metrics through the HTTP contract.
