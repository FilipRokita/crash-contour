import assert from "node:assert/strict";
import { test } from "node:test";
import { suggest } from "./roads.ts";

const roads = ["A1", "A4", "S7"];
const segments = [
  { id: "a4-1", name: "Balice to Kraków", road: "A4" },
  { id: "s7-1", name: "Kraków to Rabka", road: "S7" },
];

test("a road number suggests roads that start with it", () => {
  assert.deepEqual(suggest("a", roads, segments).roads, ["A1", "A4"]);
  assert.deepEqual(suggest("dk s7", roads, segments).roads, ["S7"]);
});

test("a name suggests segments that contain it, ignoring case", () => {
  assert.deepEqual(
    suggest("krak", roads, segments).segments.map((item) => item.id),
    ["a4-1", "s7-1"],
  );
});

test("one character never suggests segments", () => {
  assert.deepEqual(suggest("k", roads, segments).segments, []);
});
