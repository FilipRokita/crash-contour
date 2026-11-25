# Data import and interpretation

## Network and traffic

Download the GPR 2020/21 SHP, SDRR results and errata from [GDDKiA](https://www.gov.pl/web/gddkia/generalny-pomiar-ruchu-20202021). Extract the shape files together. The importer expects the GPR shape CRS EPSG:2180 and publishes simplified WGS84 geometry. It also accepts GeoJSON with `segment_id,road,name,length_km,start_km,end_km,region` properties and WGS84 line geometry.

Use GDAL to convert the official spreadsheets to CSV:

```sh
ogr2ogr -f CSV data/traffic.csv data/traffic.xls
ogr2ogr -f CSV data/errata.csv data/errata.xls
```

The errata overrides matching station identifiers. A normalized traffic file can instead provide `segment_id,aadt,measurement_year`. The year is optional and must refer to a confirmed compatible measurement. The bundled GPR sheet mapping leaves it unset.

## Events and coverage

Pass a local XML file, a tar archive of XML files, or a normalized CSV with `id,year,region,kind,road,chainage_km`. CSV optionally accepts `longitude,latitude`. Kinds are `crash` and `collision`, and region is the two-digit administrative code. The XML adapter classifies injury and fatality outcomes using the event participant outcome fields. The pipeline keeps only fields needed for assignment.

Deduplication groups by event identifier and excludes contradictory duplicates. An unambiguous road, region and chainage interval is the primary match. A usable reported coordinate must fall within 250 metres of that segment. The XML adapter parses geographic degrees, minutes and tenths of seconds and excludes invalid readings and administrative geocodes from matching. Outside 2020/21 a coordinate is required. GPS-only matching is off by default. Run with `--gps-fallback-m` only while validating candidates against a representative reference sample. Inspect intersections, carriageways and known route changes, and assess the impact before activating a new dataset.

Limits matter. GPR covers the surveyed reference network. Missing fields, events on other roads and changes to historical alignments reduce assignment coverage. Positive counts are observed assignments. Missing rows and unverified zero counts appear as unavailable. A reviewer may supply a coverage CSV with `segment_id,year` via `--certified` after confirming years, alignments and adequate event coverage. Only verified segment-years with compatible traffic support exposure rates. A countrywide safety ranking requires additional robustness checks.

The coverage report counts all selected records, matching outcomes, duplicates and assignment shares. It contains counts grouped by year, region, type and outcome. Keep raw inputs, reports and local conversion files in the ignored `data/` directory. Check that the selected years are complete before activating an import. Reimport is manual when updated input is available.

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
