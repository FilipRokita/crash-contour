import { expect, test } from "@playwright/test";

const style = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "base",
      type: "background",
      paint: { "background-color": "#202030" },
    },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/styles/*", (route) =>
    route.fulfill({ json: style }),
  );
});

test("select and share a segment, display data coverage, and use methodology", async ({
  page,
}) => {
  await Promise.all([
    page.waitForEvent("worker", (worker) =>
      worker.url().includes("maplibre-gl-worker"),
    ),
    page.goto("/"),
  ]);
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await expect(
    page.getByRole("option", { name: "All years (2020–2024)" }),
  ).toBeAttached();
  await page.getByRole("combobox", { name: "Period" }).selectOption("2021");
  await page.getByRole("button", { name: "Collisions", exact: true }).click();
  await page.getByRole("textbox", { name: "Search by road number" }).fill("A4");
  const first = page
    .getByRole("region", { name: "Road segments" })
    .getByRole("button")
    .first();
  await first.focus();
  await first.press("Enter");
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  await expect(page).toHaveURL(
    /year=2021.*kind=collision.*road=A4.*segment=a4-\d+/,
  );
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Methodology", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Methodology" }),
  ).toBeVisible();
});

test("select a segment by clicking it on the map", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Search by road number" })
    .fill("S19");
  // Wait for the map to finish fitting the road before looking for it.
  await page.waitForTimeout(1000);
  const canvas = page.locator(".maplibregl-canvas");
  const box = (await canvas.boundingBox())!;
  const y = box.y + box.height / 2;
  let hit = 0;
  for (let x = box.x + 4; x < box.x + box.width && !hit; x += 6) {
    await page.mouse.move(x, y);
    if (
      (await canvas.evaluate((element) => element.style.cursor)) === "pointer"
    )
      hit = x;
  }
  expect(hit).toBeGreaterThan(0);
  await page.mouse.click(hit, y);
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/segment=s19-/);
});

test("road search ignores spaces and the DK prefix", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("textbox", { name: "Search by road number" });
  for (const query of ["S 7", "dk s7"]) {
    await search.fill(query);
    await expect(
      page.getByRole("button", { name: /Warsaw to Radom/ }).first(),
    ).toBeVisible();
  }
});

test("road list works when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      return /^webgl/.test(String(args[0]))
        ? null
        : Reflect.apply(getContext, this, args);
    } as typeof getContext;
  });
  await page.goto("/");
  await expect(page.getByText("Map unavailable.")).toBeVisible();
  await page.getByRole("textbox", { name: "Search by road number" }).fill("S7");
  await page
    .getByRole("button", { name: /Warsaw to Radom/ })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
});

test("shows an API failure and recovers after retry", async ({ page }) => {
  await page.route(
    "**/api/dataset",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.goto("/");
  await expect(
    page.getByText("Road data is temporarily unavailable."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("textbox", { name: "Search by road number" }),
  ).toBeVisible();
});

test("opens on all years and all events", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveValue(
    "all",
  );
  const kinds = page.getByRole("group", { name: "Events" }).getByRole("button");
  await expect(kinds.first()).toHaveText("All");
  await expect(kinds.first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Events per year on a segment")).toBeVisible();
  await page.getByRole("textbox", { name: "Search by road number" }).fill("S7");
  await page
    .getByRole("button", { name: /Warsaw to Radom/ })
    .first()
    .click();
  const detail = page.getByRole("region", { name: "Selected segment" });
  await expect(detail.getByText("Recorded events · 2020–2024")).toBeVisible();
  await expect(detail.getByText("All events")).toBeVisible();
  await expect(page).not.toHaveURL(/year=|kind=/);
});

test("a link to one year and one kind restores that view", async ({ page }) => {
  await page.goto("/?year=2021&kind=crash");
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveValue(
    "2021",
  );
  await expect(
    page.getByRole("button", { name: "Crashes", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Crashes per year on a segment")).toBeVisible();
});

test("the ranking opens a road, then a segment, and Back climbs one level", async ({
  page,
}) => {
  await page.goto("/");
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  await expect(
    panel.getByRole("heading", { name: "Road ranking" }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: /km surveyed/ }).first(),
  ).toBeVisible();
  await panel
    .getByRole("button", { name: /^\d+\s*S7/ })
    .first()
    .click();
  await expect(page).toHaveURL(/road=S7/);
  await expect(
    page.getByRole("textbox", { name: "Search by road number" }),
  ).toHaveValue("S7");
  await panel
    .getByRole("region", { name: "Road segments" })
    .getByRole("button")
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "S7 segments" }).click();
  await expect(page).not.toHaveURL(/segment=/);
  await expect(page).toHaveURL(/road=S7/);
  await panel.getByRole("button", { name: "Ranking" }).click();
  await expect(page).not.toHaveURL(/road=/);
  await expect(
    panel.getByRole("heading", { name: "Road ranking" }),
  ).toBeVisible();
});

test("the ranking switches to events per km", async ({ page }) => {
  await page.goto("/");
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  const rows = panel.getByRole("button", { name: /km surveyed/ });
  await expect(rows.first()).toBeVisible();
  await panel.getByRole("button", { name: "Per km" }).click();
  await expect(panel.getByRole("button", { name: "Per km" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel.getByText(/per km a year/)).toBeVisible();
});

test("a partial road number filters the ranking and a miss shows an empty state", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("textbox", { name: "Search by road number" });
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  await search.fill("S");
  await expect(
    panel.getByRole("heading", { name: 'Roads matching "S"' }),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: /A4/ })).toHaveCount(0);
  await search.fill("Z99");
  await expect(panel.getByText('No road matches "Z99".')).toBeVisible();
  await panel.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(
    panel.getByRole("heading", { name: "Road ranking" }),
  ).toBeVisible();
});

test("an old link to a road and a segment opens the segment with Back to the road", async ({
  page,
}) => {
  await page.goto("/?road=S7&segment=s7-1");
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "S7 segments" }).click();
  await expect(
    panel.getByRole("region", { name: "Road segments" }),
  ).toBeVisible();
});
