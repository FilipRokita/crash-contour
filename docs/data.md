# Data import and interpretation

Prepare the road network, traffic measurements and event records, then run a dry run before activating the dataset.

## Sources and formats

### Network and traffic

The import was verified using the GPR 2020/21 SHP, SDRR results and errata from [GDDKiA](https://www.gov.pl/web/gddkia/generalny-pomiar-ruchu-20202021). Extract the shape files together. The importer expects the GPR shape CRS EPSG:2180 and publishes simplified WGS84 geometry. It also accepts GeoJSON with `segment_id,road,name,length_km,start_km,end_km,region` properties and WGS84 line geometry.

Use GDAL to convert the official spreadsheets to CSV. The Dev Container installs `gdal-bin`, which provides `ogr2ogr`. For an existing Dev Container, rerun `bash .devcontainer/setup.sh` to install it.

```sh
ogr2ogr -f CSV data/traffic.csv data/traffic.xls
ogr2ogr -f CSV data/errata.csv data/errata.xls
```

The errata overrides matching station identifiers. A normalized traffic file can instead provide `segment_id,aadt,measurement_year`. The year is optional and must refer to a confirmed compatible measurement. The bundled GPR sheet mapping leaves it unset.

### Event records

Use an XML export of crash and collision records from the Polish police register, System Ewidencji Wypadków i Kolizji.

Pass a local XML file, a tar archive of XML files, or a normalized CSV with `id,year,region,kind,road,chainage_km`. CSV optionally accepts `longitude,latitude`. Kinds are `crash` and `collision`, and region is the two-digit administrative code. The XML adapter classifies injury and fatality outcomes using the event participant outcome fields. The pipeline keeps only fields needed for assignment.

A malformed CSV row stops the import and the error names the row. The traffic CSV skips blank rows and empty `aadt` cells. A year that is not a plain number makes the record invalid.

Keep raw inputs, reports and local conversion files in an ignored directory such as `data/`. Use synthetic fixtures for tests. Publish only aggregate statistics, segment geometry and dataset metadata. Keep map attribution and road and traffic citations with the views that use them.

## Import a dataset

```mermaid
flowchart TD
    Files["Prepare input files"] --> DryRun["Run a dry run"]
    DryRun --> Report["Review the coverage report"]
    Report -->|Inputs need changes| Files
    Report -->|Coverage confirmed| Activate["Activate the dataset"]
    Activate -->|If needed| Rollback["Restore the previous dataset"]
```

1. **Run a dry run.** Set `--years` to match the years you want to import from your input files.

   ```sh
   npm run data:import -- \
     --events data/events.tar.xz --roads data/roads.shp \
     --traffic data/traffic.csv --errata data/errata.csv \
     --years 2020,2021 \
     --report data/coverage.json --dry-run
   ```

2. **Review the report.** Confirm that the selected years are complete. The report counts all input records, matching outcomes, duplicates and assignment shares. It classifies records outside `--years` as invalid and breaks down results by year, region, event type and outcome.
3. **Activate the dataset.** Rerun the command without `--dry-run`. Reimport manually when updated input is available.

The snapshot id follows the input files, the selected years, the GPS fallback and the reference years of the matcher. Changing any of them creates a new snapshot instead of reporting that the dataset is already imported.

The previous snapshot remains available for rollback. Use `npm run data:rollback` to restore it or `npm run data:prune` to delete archived versions. When changing activation, verify retries and concurrent writes.

## Matching and coverage

Deduplication groups by event identifier and excludes contradictory duplicates. The importer matches by road and chainage interval, using the region when available. When these fields identify one segment, a usable reported coordinate must fall within 250 metres of it. The XML adapter parses geographic degrees, minutes and tenths of seconds and discards invalid or out-of-bounds readings. Outside 2020/21 a coordinate is required.

GPS fallback is off by default. Run with `--gps-fallback-m` only while validating candidates against a representative reference sample. Inspect intersections, carriageways and known route changes, and check historical alignment and assignment quality before changing coverage or exposure rules.

GPR covers the surveyed reference network. Missing fields, events on other roads and changes to historical alignments reduce assignment coverage. Positive counts are observed assignments. Missing rows and unverified zero counts appear as unavailable. A reviewer may supply a coverage CSV with `segment_id,year` via `--certified` after confirming years, alignments and adequate event coverage. Only verified segment-years with compatible traffic support exposure rates. A countrywide safety ranking requires additional robustness checks.

## Full import verification

The 2018–2024 local run processed 2,987,446 input rows and assigned 173,248 events to 1,706 of 2,290 reference segments. This is 5.8% of distinct input events, which includes events across roads outside the surveyed network and records with insufficient locations. Within the narrower group of 276,150 assigned or ambiguous reference candidates, 62.7% were assigned.

| Year | Assigned crashes | Assigned collisions |
| ---- | ---------------: | ------------------: |
| 2018 |            2,078 |              22,021 |
| 2019 |            2,071 |              24,009 |
| 2020 |            1,715 |              22,526 |
| 2021 |            1,801 |              26,347 |
| 2022 |            1,612 |              21,900 |
| 2023 |            1,451 |              21,386 |
| 2024 |            1,508 |              22,823 |

All seven yearly totals were checked against both PostgreSQL and the HTTP API. The local database used about 13 MB with two snapshots. A comparison against GPR 2025 identified many segments needing historical alignment review. The first dataset provides assigned counts and reference traffic. Exposure-normalized rates and a nationwide ranking require certified segment-years and compatible traffic periods.
