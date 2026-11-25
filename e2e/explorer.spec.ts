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
  await expect(page.getByText("Data coverage: 2020–2024")).toBeVisible();
  await page.getByRole("combobox", { name: "Year" }).selectOption("2021");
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
    /year=2021.*kind=collision.*road=A4.*segment=a4-1/,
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
