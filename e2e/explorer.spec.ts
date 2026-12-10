import { expect, test, type Page } from "@playwright/test";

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

/** On a phone the results sheet starts as a peek, so open it before reading the ranking. */
async function openResults(page: Page, isMobile: boolean) {
  if (isMobile)
    await page.getByRole("button", { name: "Expand results" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/styles/*", (route) =>
    route.fulfill({ json: style }),
  );
});

test("select and share a segment, display data coverage, and use methodology", async ({
  page,
  isMobile,
}) => {
  await Promise.all([
    page.waitForEvent("worker", (worker) =>
      worker.url().includes("maplibre-gl-worker"),
    ),
    page.goto("/"),
  ]);
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await expect(
    page.getByRole("option", { name: "All years", exact: true }),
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
  if (isMobile) {
    await page.getByRole("button", { name: "About the map" }).click();
    await page.getByRole("link", { name: "Full methodology" }).click();
  } else {
    await page.getByRole("link", { name: "Methodology", exact: true }).click();
  }
  await expect(
    page.getByRole("heading", { name: "Methodology" }),
  ).toBeVisible();
});

test("select a segment by clicking it on the map", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Search by road number" })
    .fill("S19");
  // Wait for the map to finish fitting the road before looking for it.
  await page.waitForTimeout(1000);
  const canvas = page.locator(".maplibregl-canvas");
  const box = (await canvas.boundingBox())!;
  // On a phone the sheet covers the lower part of the map.
  const y = box.y + (isMobile ? 240 : box.height / 2);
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

test("opens on all years and all events", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveValue(
    "all",
  );
  const kinds = page.getByRole("group", { name: "Events" }).getByRole("button");
  await expect(kinds.first()).toHaveText("All");
  await expect(kinds.first()).toHaveAttribute("aria-pressed", "true");
  if (!isMobile)
    await expect(page.getByText("Events per year on a segment")).toBeVisible();
  await page.getByRole("textbox", { name: "Search by road number" }).fill("S7");
  await page
    .getByRole("button", { name: /Warsaw to Radom/ })
    .first()
    .click();
  const detail = page.getByRole("region", { name: "Selected segment" });
  await expect(detail.getByText(/events in \d+ years/)).toBeVisible();
  await expect(detail.getByText(/crashes \(/)).toBeVisible();
  await expect(page).not.toHaveURL(/year=|kind=/);
});

test("a link to one year and one kind restores that view", async ({
  page,
  isMobile,
}) => {
  await page.goto("/?year=2021&kind=crash");
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveValue(
    "2021",
  );
  await expect(
    page.getByRole("button", { name: "Crashes", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  if (!isMobile)
    await expect(page.getByText("Crashes per year on a segment")).toBeVisible();
});

test("the ranking opens a road, then a segment, and Back climbs one level", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await openResults(page, isMobile);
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

test("the ranking switches to events per km", async ({ page, isMobile }) => {
  await page.goto("/");
  await openResults(page, isMobile);
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  const rows = panel.getByRole("button", { name: /km surveyed/ });
  await expect(rows.first()).toBeVisible();
  await panel.getByRole("button", { name: "Per km", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "Per km", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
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

test("the segment card shows every year, the crash share and per km", async ({
  page,
}) => {
  await page.goto("/?road=S7&segment=s7-1");
  const card = page.getByRole("region", { name: "Selected segment" });
  const bars = card.getByRole("list", { name: "events per year" });
  await expect(bars.getByRole("listitem")).toHaveCount(5);
  await expect(card.getByText(/a year per km/)).toBeVisible();
  await expect(card.getByText(/crashes \(/)).toBeVisible();
  await page.getByRole("button", { name: "Crashes", exact: true }).click();
  await expect(card.getByText(/crashes \(/)).toHaveCount(0);
  await expect(
    card.getByRole("list", { name: "crashes per year" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Period" }).selectOption("2021");
  await expect(card.getByText(/crashes in 2021/)).toBeVisible();
  await expect(
    card.getByRole("listitem").filter({ hasText: "2021" }),
  ).toHaveAttribute("data-active", "true");
});

test("years without a reliable count are dashed, not zero", async ({
  page,
}) => {
  await page.route("**/segments/s7-1/history", (route) =>
    route.fulfill({
      json: {
        dataset: "x",
        segment_id: "s7-1",
        years: [
          { year: 2020, crashes: 1, collisions: 4, total: 5 },
          { year: 2021, crashes: null, collisions: null, total: null },
        ],
      },
    }),
  );
  await page.goto("/?road=S7&segment=s7-1");
  const card = page.getByRole("region", { name: "Selected segment" });
  await expect(
    card.getByRole("listitem", { name: "2021: no reliable count" }),
  ).toBeVisible();
  // Years missing from the response read as no count too.
  await expect(
    card.getByRole("listitem", { name: "2024: no reliable count" }),
  ).toBeVisible();
});

test("a failed history request leaves the card usable", async ({ page }) => {
  await page.route("**/segments/s7-1/history", (route) =>
    route.fulfill({ status: 503 }),
  );
  await page.goto("/?road=S7&segment=s7-1");
  const card = page.getByRole("region", { name: "Selected segment" });
  await expect(
    card.getByText("Could not load the yearly values."),
  ).toBeVisible();
  await expect(card.getByRole("heading", { level: 2 })).toBeVisible();
});

test.describe("phone layout", () => {
  test.skip(({ isMobile }) => !isMobile, "phone only");

  test("the sheet starts as a peek and opens with the Ranking button", async ({
    page,
  }) => {
    await page.goto("/");
    const handle = page.getByRole("button", { name: "Expand results" });
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("heading", { name: "Road ranking" }),
    ).toBeHidden();
    await page.getByRole("button", { name: /^Ranking/ }).click();
    await expect(
      page.getByRole("button", { name: "Collapse results" }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("heading", { name: "Road ranking" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Collapse results" }).click();
    await expect(
      page.getByRole("heading", { name: "Road ranking" }),
    ).toBeHidden();
  });

  test("choosing a road by search opens the sheet", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("textbox", { name: "Search by road number" })
      .fill("S7");
    await expect(
      page.getByRole("button", { name: "Collapse results" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Road segments" }),
    ).toBeVisible();
  });

  test("a link to a segment opens the sheet on the segment", async ({
    page,
  }) => {
    await page.goto("/?road=S7&segment=s7-1");
    await expect(
      page.getByRole("region", { name: "Selected segment" }),
    ).toBeVisible();
  });

  test("the ? sheet explains the map, holds the legend and credits", async ({
    page,
  }) => {
    await page.goto("/");
    const help = page.getByRole("button", { name: "About the map" });
    await expect(page.getByRole("region", { name: "Legend" })).toBeHidden();
    await help.click();
    const dialog = page.getByRole("dialog", { name: "Reading the map" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("region", { name: "Legend" })).toBeVisible();
    await expect(dialog.getByText("W. stands for junction")).toBeVisible();
    await expect(dialog.getByText(/OpenFreeMap/)).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: "Full methodology" }),
    ).toHaveAttribute("href", "/methodology");
    await expect(
      dialog.getByRole("link", { name: "Filip Rokita" }),
    ).toHaveAttribute("href", "https://www.filiprokita.com");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
  });

  test("nothing scrolls sideways and the main controls are easy to hit", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Expand results" }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    for (const target of [
      page.getByRole("button", { name: "About the map" }),
      page.getByRole("combobox", { name: "Period" }),
      page.locator(".road-search"),
      page.getByRole("button", { name: /^Ranking/ }),
      page.getByRole("button", { name: "Expand results" }),
    ]) {
      const box = (await target.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
  });
});

test("the legend card sits on the map on a desktop", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Legend" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "About the map" }),
  ).toBeHidden();
});

test("the ranking shows a loading state, then the data", async ({
  page,
  isMobile,
}) => {
  await page.route("**/api/datasets/*/summary", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto("/");
  await openResults(page, isMobile);
  await expect(page.locator(".rank-list[aria-busy='true']")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /km surveyed/ }).first(),
  ).toBeVisible();
});

test("a failed statistics request shows an error in the ranking and retries", async ({
  page,
  isMobile,
}) => {
  await page.route(
    "**/api/datasets/*/summary",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.goto("/");
  await openResults(page, isMobile);
  await expect(page.getByText("Could not load this data.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("button", { name: /km surveyed/ }).first(),
  ).toBeVisible();
});

test("the demo dataset is labelled", async ({ page, isMobile }) => {
  test.skip(isMobile, "the label sits in the desktop filter card");
  await page.goto("/");
  await expect(page.getByText("Demo data")).toBeVisible();
});

test("a segment with no reliable count says n/a, not zero", async ({
  page,
}) => {
  await page.route("**/api/datasets/*/summary", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const item of body.statistics)
      if (item.segment_id === "s7-1")
        Object.assign(item, {
          crashes: null,
          collisions: null,
          total: null,
          years_counted: 0,
        });
    await route.fulfill({ response, json: body });
  });
  await page.goto("/?road=S7&segment=s7-1");
  const card = page.getByRole("region", { name: "Selected segment" });
  await expect(card.locator(".big-number strong")).toHaveText("n/a");
  await expect(card.getByText(/This is not the same as zero/)).toBeVisible();
});

test("the page loads without console errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  await page.goto("/?road=S7&segment=s7-1");
  await expect(
    page.getByRole("region", { name: "Selected segment" }),
  ).toBeVisible();
  expect(problems).toEqual([]);
});

test("a road with no reliable count is not listed as zero", async ({
  page,
  isMobile,
}) => {
  await page.route("**/api/datasets/*/summary", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const item of body.statistics)
      if (item.segment_id.startsWith("s19-"))
        Object.assign(item, {
          crashes: null,
          collisions: null,
          total: null,
          years_counted: 0,
        });
    await route.fulfill({ response, json: body });
  });
  await page.goto("/");
  await openResults(page, isMobile);
  await expect(
    page.getByRole("button", { name: /km surveyed/ }).first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /S19/ })).toHaveCount(0);
});

test("Back from a segment link without a road lands on that road", async ({
  page,
}) => {
  await page.goto("/?segment=s7-1");
  await page.getByRole("button", { name: "S7 segments" }).click();
  await expect(
    page.getByRole("region", { name: "Road segments" }),
  ).toBeVisible();
});
