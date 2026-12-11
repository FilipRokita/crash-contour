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

async function choosePeriod(page: Page, label: string) {
  await page.getByRole("combobox", { name: "Period" }).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}

/** Typing only suggests, so choose the first suggestion, as Enter does. */
async function pickRoad(page: Page, text: string) {
  const search = page.getByRole("combobox", { name: "Search by road number" });
  await search.fill(text);
  await search.press("Enter");
}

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
  await page.getByRole("combobox", { name: "Period" }).click();
  await expect(
    page.getByRole("option", { name: "All years", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await choosePeriod(page, "2021");
  await page.getByRole("button", { name: "Collisions", exact: true }).click();
  await pickRoad(page, "A4");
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

// The first map click picks a whole road, so the road is opened first and the click then picks a segment.
test("select a segment by clicking it on the map", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await pickRoad(page, "S19");
  // Wait for the map to finish fitting the road before looking for it.
  await page.waitForTimeout(1000);
  const canvas = page.locator(".maplibregl-canvas");
  const box = (await canvas.boundingBox())!;
  // On a phone the sheet covers the lower part of the map, so look higher up. A thin line can
  // fall between two scan positions, so try a few rows.
  const rows = isMobile
    ? [180, 210, 240, 270]
    : [0.35, 0.45, 0.5, 0.6].map((f) => box.height * f);
  let hit = 0;
  let y = 0;
  for (const row of rows) {
    y = box.y + row;
    for (let x = box.x + 4; x < box.x + box.width && !hit; x += 2) {
      await page.mouse.move(x, y);
      if (
        (await canvas.evaluate((element) => element.style.cursor)) === "pointer"
      )
        hit = x;
    }
    if (hit) break;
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
  const search = page.getByRole("combobox", { name: "Search by road number" });
  for (const query of ["S 7", "dk s7"]) {
    await search.fill(query);
    await search.press("Enter");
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
  await pickRoad(page, "S7");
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
    page.getByRole("combobox", { name: "Search by road number" }),
  ).toBeVisible();
});

test("opens on all years and all events", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Period" })).toContainText(
    "All years",
  );
  const kinds = page.getByRole("group", { name: "Events" }).getByRole("button");
  await expect(kinds.first()).toHaveText("All");
  await expect(kinds.first()).toHaveAttribute("aria-pressed", "true");
  if (!isMobile)
    await expect(page.getByText("Events per year on a segment")).toBeVisible();
  await pickRoad(page, "S7");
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
  await expect(page.getByRole("combobox", { name: "Period" })).toContainText(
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
    page.getByRole("combobox", { name: "Search by road number" }),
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

test("typing only suggests, and picking a suggestion changes the ranking", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await openResults(page, isMobile);
  const search = page.getByRole("combobox", { name: "Search by road number" });
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  await search.fill("S");
  const list = page.getByRole("listbox", { name: "Search results" });
  await expect(list.getByRole("option", { name: /S7/ })).toBeVisible();
  await expect(list.getByRole("option", { name: /A4/ })).toHaveCount(0);
  await expect(
    panel.getByRole("heading", { name: "Road ranking" }),
  ).toBeAttached();
  await search.fill("Z99");
  await expect(page.getByText('Nothing matches "Z99".')).toBeVisible();
  await search.fill("S7");
  await list.getByRole("option", { name: /Whole road/ }).click();
  await expect(page).toHaveURL(/road=S7/);
  await page.getByRole("button", { name: "Clear road search" }).click();
  await expect(search).toHaveValue("");
});

test("the Show all button stays put when the metric changes", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await openResults(page, isMobile);
  // Let the sheet finish growing before measuring.
  await page.waitForTimeout(500);
  const panel = page.getByRole("complementary", {
    name: "Ranking and segment",
  });
  const button = panel.getByRole("button", { name: /^Show all/ });
  const before = await button.boundingBox();
  await panel.getByRole("button", { name: "Per km", exact: true }).click();
  await expect(panel.getByText(/per km a year/)).toBeVisible();
  const after = await button.boundingBox();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(1);
  await panel.getByRole("button", { name: "Total", exact: true }).click();
  await expect(panel.getByText(/per km a year/)).toHaveCount(0);
  expect(Math.abs((await button.boundingBox())!.y - before!.y)).toBeLessThan(1);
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
  await choosePeriod(page, "2021");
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
    await pickRoad(page, "S7");
    await expect(
      page.getByRole("button", { name: "Collapse results" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Road segments" }),
    ).toBeVisible();
  });

  test("the period selector and the event toggle are equally tall", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = await page
      .getByRole("combobox", { name: "Period" })
      .boundingBox();
    const toggle = await page.locator(".event-toggle").boundingBox();
    expect(
      Math.abs((trigger?.height ?? 0) - (toggle?.height ?? 99)),
    ).toBeLessThan(1);
  });

  test("the search suggests segments by name and picking one opens it", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("combobox", { name: "Search by road number" })
      .fill("section");
    await page
      .getByRole("listbox", { name: "Search results" })
      .getByRole("option")
      .first()
      .click();
    await expect(
      page.getByRole("region", { name: "Selected segment" }),
    ).toBeVisible();
  });

  test("a collapsed sheet can still step back", async ({ page }) => {
    await page.goto("/?road=S7&segment=s7-1");
    await page.getByRole("button", { name: "Collapse results" }).click();
    await page.getByRole("button", { name: "Back to S7 segments" }).click();
    await expect(page).not.toHaveURL(/segment=/);
    await page.getByRole("button", { name: "Back to ranking" }).click();
    await expect(page).not.toHaveURL(/road=/);
    await expect(page.getByRole("button", { name: /^Back to/ })).toHaveCount(0);
  });

  test("a collapsed sheet stays collapsed and peeks at the current choice", async ({
    page,
  }) => {
    await page.goto("/?road=S7&segment=s7-1");
    await page.getByRole("button", { name: "Collapse results" }).click();
    const search = page.getByRole("combobox", {
      name: "Search by road number",
    });
    await search.fill("A4");
    await search.press("Enter");
    await expect(
      page.getByRole("button", { name: "Expand results" }),
    ).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".sheet-peek")).toContainText("A4");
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
    // Focusing the sheet while it slides in must not scroll the page.
    expect(
      await page.evaluate(
        () => document.querySelector(".explorer")!.scrollTop + window.scrollY,
      ),
    ).toBe(0);
    await expect(dialog.getByRole("region", { name: "Legend" })).toBeVisible();
    await expect(dialog.getByText("W. stands for junction")).toBeVisible();
    await expect(dialog.getByText(/OpenFreeMap/)).toHaveCount(0);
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

test("the search shows what is chosen: a road, then a segment", async ({
  page,
}) => {
  await page.goto("/?road=S7");
  const search = page.getByRole("combobox", { name: "Search by road number" });
  await expect(search).toHaveValue("S7");
  await page.goto("/?road=S7&segment=s7-1");
  const name = await page
    .getByRole("region", { name: "Selected segment" })
    .getByRole("heading", { level: 2 })
    .innerText();
  await expect(search).toHaveValue(name);
  await search.focus();
  await page.keyboard.type("S19");
  await expect(search).toHaveValue("S19");
  // Typing only suggests: the choice stays until something else is picked.
  await expect(page).toHaveURL(/segment=/);
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue(name);
});

test("the period list opens, moves with the keyboard and closes", async ({
  page,
}) => {
  await page.goto("/");
  const period = page.getByRole("combobox", { name: "Period" });
  await period.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("listbox", { name: "Period" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(period).toContainText("2024");
  await expect(page).toHaveURL(/year=2024/);
  await period.click();
  await page.mouse.click(5, 300);
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("the search box keeps its size whether or not it holds text", async ({
  page,
}) => {
  await page.goto("/");
  const box = page.locator(".road-search");
  const before = await box.boundingBox();
  await page
    .getByRole("combobox", { name: "Search by road number" })
    .fill("S7");
  const after = await box.boundingBox();
  expect(after!.height).toBe(before!.height);
  expect(after!.width).toBe(before!.width);
});

test("on a phone the help button never overlaps the search box", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phone only");
  await page.goto("/");
  const search = (await page.locator(".road-search").boundingBox())!;
  const help = (await page
    .getByRole("button", { name: "About the map" })
    .boundingBox())!;
  expect(search.x + search.width).toBeLessThanOrEqual(help.x);
});
