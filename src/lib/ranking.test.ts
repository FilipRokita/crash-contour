import assert from "node:assert/strict";
import { test } from "node:test";
import { rankRoads, rankSegments, type RankInput } from "./ranking.ts";

function item(
  id: string,
  road: string,
  lengthKm: number,
  count: number | null,
  years = 1,
): RankInput {
  return { id, road, name: id, lengthKm, count, years };
}

test("roads rank by the sum of reliable counts and skip n/a", () => {
  const rows = rankRoads(
    [
      item("a1", "A1", 10, 5),
      item("a2", "A1", 10, null),
      item("b1", "S7", 20, 12),
    ],
    "total",
  );
  assert.deepEqual(
    rows.map((row) => [row.road, row.total, row.km, row.segments]),
    [
      ["S7", 12, 20, 1],
      ["A1", 5, 20, 2],
    ],
  );
});

test("per km divides the yearly count by the length of reliable segments only", () => {
  const [row] = rankRoads(
    [
      item("a", "A4", 10, 20, 2),
      item("b", "A4", 10, null, 0),
      item("c", "A4", 5, 10, 1),
    ],
    "perKm",
  );
  // (20 / 2 + 10 / 1) events a year over 15 km.
  assert.equal(row.perKm, 20 / 15);
  assert.equal(row.km, 25);
});

test("per km leaves out roads with no reliable segment", () => {
  const rows = rankRoads([item("a", "A1", 10, null)], "perKm");
  assert.deepEqual(rows, []);
});

test("equal totals are ordered by natural road order", () => {
  const rows = rankRoads(
    [item("a", "A10", 1, 4), item("b", "A2", 1, 4), item("c", "12", 1, 4)],
    "total",
  );
  assert.deepEqual(
    rows.map((row) => row.road),
    ["12", "A2", "A10"],
  );
});

test("segments by total keep input order for ties and put n/a last", () => {
  const rows = rankSegments(
    [
      item("n", "A1", 5, null),
      item("x", "A1", 5, 3),
      item("y", "A1", 5, 3),
      item("z", "A1", 5, 9),
    ],
    "total",
  );
  assert.deepEqual(
    rows.map((row) => row.id),
    ["z", "x", "y", "n"],
  );
});

test("segments under 2 km and n/a segments are not ranked per km", () => {
  const rows = rankSegments(
    [
      item("short", "A1", 1.9, 50),
      item("edge", "A1", 2, 10),
      item("long", "A1", 10, 30),
      item("n", "A1", 10, null),
    ],
    "perKm",
  );
  assert.deepEqual(
    rows.map((row) => [row.id, row.perKm]),
    [
      ["edge", 5],
      ["long", 3],
    ],
  );
});

test("a road whose segments are all n/a is not ranked, not shown as zero", () => {
  const rows = rankRoads(
    [item("a", "A1", 10, null), item("b", "S7", 10, 0)],
    "total",
  );
  assert.deepEqual(
    rows.map((row) => [row.road, row.total]),
    [["S7", 0]],
  );
});
