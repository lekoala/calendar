import { expect, test } from "@playwright/test";
import { Temporal } from "temporal-polyfill";
import {
  anchorDate,
  closePanel,
  flushRender,
  gotoDate,
  mini,
  miniVerdict,
  openDayFrom,
  openPanel,
  setMiniYear,
  setView,
  weekdayFrom,
} from "../support/showcase-helpers.js";

/**
 * The showcase's own application chrome: mini-month, search palette, tools
 * shelf, live strip, responsive side panel. None of it is a core contract, so
 * it stays out of the default browser run and is launched by `test:showcase`.
 */

test("the shell fills the viewport and only the calendar scrolls", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  const box = await page.evaluate(() => ({
    documentOverflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    shellHeight: document.getElementById("shell")?.getBoundingClientRect().height ?? 0,
    viewport: window.innerHeight,
    scroller: document.querySelector(".cv-scroller")?.clientHeight ?? 0,
  }));
  expect(box.documentOverflow).toBe(0);
  expect(Math.round(box.shellHeight)).toBe(box.viewport);
  // The chrome is one topbar, one toolbar row and one status line: the grid
  // gets the rest of the viewport, on a phone as much as on a desktop.
  expect(box.scroller).toBeGreaterThan(box.viewport * 0.7);
});
test("the view menu switches views and names the current one", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  // Narrow viewports deliberately open on a single day, so the label is
  // whatever the shell chose: assert it follows, not a fixed name.
  const anchor = await anchorDate(page);
  const initial = await page.evaluate(
    () => /** @type {any} */ (document.querySelector("calendar-view")).view,
  );
  await page.click("#view-toggle");
  await expect(page.locator("#view-menu")).toBeVisible();
  await expect(page.locator(`#view-menu [data-view="${initial}"]`)).toHaveAttribute("aria-checked", "true");

  await page.click('#view-menu [data-view="month"]');
  await flushRender(page);
  await expect(page.locator("#view-menu")).toBeHidden();
  await expect(page.locator(".cv-month-day").first()).toBeVisible();
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", anchor.toString());
  await expect(page.locator("#view-label")).toHaveText("Month");

  // Digit shortcuts are the reason one trigger can replace seven buttons.
  await page.locator("calendar-view").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("7");
  await flushRender(page);
  await expect(page.locator("#view-label")).toHaveText("List");
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", anchor.toString());
});
test("the search palette reveals a loaded event on its date", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await closePanel(page);
  await page.click("#search-toggle");
  await expect(page.locator("#search-dialog")).toBeVisible();
  // `<combo-box>` enhances a real `input list`, and its suggestions come from
  // an async `load(query, { signal })` - the same abort-aware style as the calendar source.
  await page.fill("#tools-search", "live sync");
  await expect(page.locator('.cb-option:has-text("Live sync")')).toBeVisible();
  // "Live sync" is seeded on the next opening day, whichever weekday that is.
  const liveDay = await page.evaluate(() =>
    String(/** @type {any} */ (document.querySelector("calendar-view")).getEventById("live").start).slice(
      0,
      10,
    ),
  );
  await page.locator('.cb-option:has-text("Live sync")').first().click();
  await flushRender(page);
  await expect(page.locator("#search-dialog")).toBeHidden();
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", liveDay);
  await expect(page.locator("#cockpit .sc-last")).toContainText("search → live");
  // Navigation, not a value: reopening starts from an empty query, with no
  // picker and none of the previous search's transient results.
  await page.click("#search-toggle");
  await expect(page.locator("#tools-search")).toHaveValue("");
  await expect(page.locator(".cb-popover")).toBeHidden();
});
test("the palette opens quiet, and closes without the keyboard", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await closePanel(page);
  await page.click("#search-toggle");
  await expect(page.locator("#search-dialog")).toBeVisible();
  // Every suggestion comes from `load()`, so there is nothing to show below
  // `minChars`: the picker stays shut instead of opening on a state row.
  await expect(page.locator(".cb-popover")).toBeHidden();
  await page.fill("#tools-search", "r");
  await expect(page.locator(".cb-popover")).toBeHidden();
  await page.fill("#tools-search", "road");
  await expect(page.locator(".cb-option").first()).toBeVisible();

  await page.click("#search-dialog .close");
  await expect(page.locator("#search-dialog")).toBeHidden();
  await expect(page.locator(".cb-popover")).toBeHidden();

  // The backdrop dismisses every sheet in the shell, not just this one.
  await page.click("#search-toggle");
  await expect(page.locator("#search-dialog")).toBeVisible();
  await page.mouse.click(20, 20);
  await expect(page.locator("#search-dialog")).toBeHidden();
});
test("the search picker belongs to its dialog, and follows the locale", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await closePanel(page);
  await page.click("#search-toggle");
  await page.fill("#tools-search", "sprint");
  await expect(page.locator(".cb-option").first()).toBeVisible();
  // The picker is a `popover="manual"` parented to the nearest ancestor
  // dialog. That is the whole reason the search is a palette rather than a
  // field inside the side panel, which is itself a popover below 64rem.
  expect(
    await page.evaluate(() => {
      const picker = /** @type {HTMLElement | null} */ (document.querySelector(".cb-popover"));
      return { parent: picker?.parentElement?.id, mode: picker?.popover };
    }),
  ).toEqual({ parent: "search-dialog", mode: "manual" });
  // Rich rows are DOM nodes here too, so a suggestion carries the detail a
  // single line cannot.
  await expect(page.locator(".cb-option .sc-hit").first()).toBeVisible();
  await expect(page.locator(".cb-option small").first()).not.toBeEmpty();

  // Escape unwinds one layer at a time: the picker first, the palette after.
  await page.keyboard.press("Escape");
  await expect(page.locator(".cb-popover")).toBeHidden();
  await expect(page.locator("#search-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#search-dialog")).toBeHidden();

  await page.click("#account-toggle");
  await page.click('#locale-chips [data-locale="fr"]');
  await page.keyboard.press("Escape");
  await page.click("#search-toggle");
  await page.fill("#tools-search", "zzzzz");
  // `messages` is snapshotted per instance, so the locale switch has to
  // reconfigure it - and does.
  await expect(page.locator(".cb-empty")).toContainText("Aucune réservation");
});
test("the mini month navigates the anchor date and shows ISO weeks", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  const anchor = await anchorDate(page);
  await expect(page.locator(mini.anchor)).toHaveText(String(anchor.day));
  // Temporal already answers this: no date library, no extra option. The
  // number belongs to the first day the grid renders, whichever it is.
  const firstCell = await page.locator(mini.days).first().getAttribute("data-date");
  await expect(page.locator(mini.weekNumbers).first()).toHaveText(
    String(Temporal.PlainDate.from(/** @type {string} */ (firstCell)).weekOfYear),
  );
  // A week away, staying inside the anchor's own month so the cell is always
  // one of the six rendered rows.
  const other = anchor.day <= 21 ? anchor.add({ days: 7 }) : anchor.subtract({ days: 7 });
  await page.click(mini.day(other));
  await flushRender(page);
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", other.toString());
  await expect(page.locator(mini.anchor)).toHaveText(String(other.day));
});
test("the month and year header drives the mini grid without navigating", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  const anchor = await anchorDate(page);
  // The component's header is a month select next to a year field, so the
  // label is the month alone and the sidebar keeps its width.
  const monthText = await page.evaluate(() => {
    const select = /** @type {any} */ (document.querySelector("#mini select"));
    return select.options[select.selectedIndex]?.text ?? "";
  });
  expect(monthText).toBe(
    new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(anchor.year, anchor.month - 1, 1)),
    ),
  );
  const noOverflow = await page.evaluate(() => {
    const sidebar = /** @type {HTMLElement} */ (document.querySelector(".sc-sidebar"));
    return sidebar.scrollWidth <= sidebar.clientWidth;
  });
  expect(noOverflow).toBe(true);
  // Mid-month in the month after the anchor: always one of the six rows.
  const nextMonth = anchor.with({ day: 1 }).add({ months: 1 });
  const target = nextMonth.with({ day: 15 });
  await page.selectOption(mini.monthSelect, String(nextMonth.month).padStart(2, "0"));
  if (nextMonth.year !== anchor.year) await setMiniYear(page, nextMonth.year);
  await expect(page.locator(mini.day(target))).toBeVisible();
  // Browsing shows another month; the main anchor only moves on day click.
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", anchor.toString());
  await page.click(mini.day(target));
  await flushRender(page);
  await expect(page.locator("#anchor-label")).toHaveAttribute("data-date", target.toString());

  const far = target.with({ year: target.year + 4, day: 1 });
  await setMiniYear(page, far.year);
  await expect(page.locator(mini.day(far))).toBeVisible();
  // The year is a free field rather than a windowed list, so a chevron past
  // December simply carries it: three months on from October lands in January
  // of the following year, and the field follows.
  const edge = far.with({ month: 10, day: 1, year: target.year + 10 });
  await setMiniYear(page, edge.year);
  await page.selectOption(mini.monthSelect, "10");
  await page.click(mini.next);
  await page.click(mini.next);
  await page.click(mini.next);
  await expect(page.locator(mini.yearField)).toHaveValue(String(edge.year + 1));
  await expect(page.locator(mini.day(edge.add({ months: 3 }).with({ day: 15 })))).toBeVisible();
});
test("short months still fill six stable rows", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // February 2021 holds four civil weeks; presentation pads it to six.
  await setMiniYear(page, 2021);
  await page.selectOption(mini.monthSelect, "02");
  await expect(page.locator(mini.days)).toHaveCount(42);
  await expect(page.locator(mini.day("2021-02-01"))).toBeVisible();
  await expect(page.locator(mini.day("2021-03-14"))).toBeVisible();
});
test("outside-month days navigate and nothing is ever disabled", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // Two halves of the same promise: no control is disabled, and no day
  // refuses activation - `dateState` never returns `disabled`, so a closed
  // or fully-booked day still navigates.
  await expect(page.locator("#mini [disabled]")).toHaveCount(0);
  await expect(page.locator('#mini td[aria-disabled="true"]')).toHaveCount(0);
  // Six stable rows always spill over at least one month edge; take whichever
  // padding day the anchor's month happens to produce.
  const outside = page.locator('#mini td[data-outside-month="true"]').first();
  const outsideIso = await outside.getAttribute("data-date");
  await outside.click();
  await flushRender(page);
  await expect(page.locator("#anchor-label")).toHaveAttribute(
    "data-date",
    /** @type {string} */ (outsideIso),
  );
});
test("the mini-month marks closed days and the active week", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // Closed follows the fixture policy (closedWeekdays) and the hidden
  // Sunday, never the weekday name: Saturday and Sunday read closed, a
  // plain working day does not. Taken from the anchor's own month, so the
  // cells exist whatever month the shell opened on.
  const anchor = await anchorDate(page);
  const firstOfMonth = anchor.with({ day: 1 });
  const saturday = weekdayFrom(firstOfMonth, 6);
  const sunday = saturday.add({ days: 1 });
  const working = weekdayFrom(firstOfMonth, 4);
  expect(await miniVerdict(page, saturday)).toBe("closed");
  expect(await miniVerdict(page, sunday)).toBe("closed");
  expect(await miniVerdict(page, working)).not.toBe("closed");
  // The anchor's civil week rides one band of seven.
  const monday = anchor.subtract({ days: anchor.dayOfWeek - 1 });
  const otherWeek = anchor.day <= 21 ? anchor.add({ days: 7 }) : anchor.subtract({ days: 7 });
  await expect(page.locator(`${mini.activeWeek} td[data-date]`)).toHaveCount(7);
  await expect(page.locator(`${mini.activeWeek} td[data-date="${monday}"]`)).toHaveCount(1);
  await expect(page.locator(`${mini.activeWeek} td[data-date="${otherWeek}"]`)).toHaveCount(0);
  // `aria-current="date"` belongs to today, which is the component's own
  // marker; the agenda anchor is application state, so it says what it is in
  // words instead of borrowing that attribute.
  await expect(page.locator(mini.anchor)).toHaveAttribute("aria-label", /shown in the agenda$/);
});
test("the viewer toggle re-marks availability without touching navigation", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  const adminMarks = await page.locator(mini.verdict("free")).count();
  expect(adminMarks).toBeGreaterThan(0);
  await expect(page.locator("#mini-legend")).toContainText("Free");
  await page.click("#tools-toggle");
  await page.click('#grid-menu [data-grid="viewer"]');
  await expect(page.locator("#mini-legend")).toContainText("Bookable for you");
  const externalMarks = await page.locator(mini.verdict("free")).count();
  // Bookable implies available, so the external set can only shrink.
  expect(externalMarks).toBeLessThanOrEqual(adminMarks);
  // Navigation is viewer-independent: an outside-month day still jumps.
  // Below 64rem the Escape that closed the tools menu also closes the
  // side panel popover, so reopen it on the way there.
  await page.keyboard.press("Escape");
  await closePanel(page);
  await openPanel(page);
  const outside = page.locator('#mini td[data-outside-month="true"]').first();
  const outsideIso = await outside.getAttribute("data-date");
  await outside.click();
  await flushRender(page);
  await expect(page.locator("#anchor-label")).toHaveAttribute(
    "data-date",
    /** @type {string} */ (outsideIso),
  );
  await expect(page.locator('#mini td[aria-disabled="true"]')).toHaveCount(0);
});
test("occupancy removes the availability dot without closing the day", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // Availability only means anything on a day the desk opens.
  const anchor = await anchorDate(page);
  const day = openDayFrom(anchor);
  const iso = day.toString();
  const nextIso = openDayFrom(day.add({ days: 1 })).toString();
  // Every active room fully occupied leaves no free interval: the dot
  // disappears while the day itself stays open (not closed, navigable).
  await page.evaluate(
    ([day, next]) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      const fill = (/** @type {string} */ resourceId) => ({
        id: `fill-${resourceId.split("-")[1]}`,
        start: `${day}T08:00:00[Europe/Brussels]`,
        end: `${day}T18:00:00[Europe/Brussels]`,
        resourceId,
      });
      calendar.events = ["room-a", "room-b", "room-c"].map(fill);
      void next;
    },
    [iso, nextIso],
  );
  // `.events =` re-renders the core; the mini follows via calendar:render.
  await flushRender(page);
  // The day stays open, but red "full" replaces the green dot: no free
  // interval remains anywhere.
  expect(await miniVerdict(page, iso)).toBe("full");
  expect(await miniVerdict(page, nextIso)).toBe("free");
});
test("a seeded fully-booked day shows red, and no day mixes markers", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // The fixture puts it a week out, on the first opening day from there.
  const fullIso = openDayFrom((await anchorDate(page)).add({ days: 6 })).toString();
  // Late in a month the +6 fixture can fall outside the six-week mini grid;
  // navigate to it to assert the seeded verdict, not the calendar month.
  await gotoDate(page, fullIso);
  expect(await miniVerdict(page, fullIso)).toBe("full");
  // One verdict per day is structural now: a cell carries a single marker and
  // that marker carries a single state, so "green and red at once" cannot be
  // encoded at all. Pin the invariant rather than the old pair of booleans.
  const mixed = await page.evaluate(
    () =>
      [...document.querySelectorAll("#mini td[data-date]")].filter(
        (cell) => cell.querySelectorAll(".sc-mini-marker").length > 1,
      ).length,
  );
  expect(mixed).toBe(0);
  await expect(page.locator("#mini-legend .is-danger")).toBeVisible();
  await expect(page.locator("#mini-legend")).toContainText(/fully booked/i);
});
test("a seeded nearly-full day shows amber from the first load", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // The three verdicts the legend names are all on screen without touching
  // anything: this fixture is the amber one, three days past the red day.
  const nearIso = openDayFrom((await anchorDate(page)).add({ days: 9 })).toString();
  // Late in a month the +9 fixture can fall outside the six-week mini grid;
  // navigate to it to assert the seeded verdict, not the calendar month.
  await gotoDate(page, nearIso);
  expect(await miniVerdict(page, nearIso)).toBe("soon");
  // Amber is a verdict about the day, not about one room: all three are busy.
  await expect(page.locator(mini.verdict("soon")).first()).toBeVisible();
  await expect(page.locator("#mini-legend .is-warning")).toBeVisible();
});
test("room and kind filters change what the core is given", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // Resource headers only exist in resource views; the filter itself does not
  // depend on the view the shell happened to open on.
  await setView(page, "resourceThreeDays");
  await expect(page.locator(".cv-resource-header")).toHaveCount(3);

  await page.locator("#room-list input").nth(2).uncheck();
  await flushRender(page);
  await expect(page.locator(".cv-resource-header")).toHaveCount(2);
  await expect(page.locator("#room-summary")).toHaveText("2/3");

  const before = await page.locator(".cv-event").count();
  // The toggled kind must be present in the opening range on every anchor
  // date: seeded kinds are a deterministic draw that can miss a kind for a
  // whole weekend, but the `seed-overlap` deadline always lands on the first
  // opening day, which the range always covers.
  await page.click('#kind-legend button[data-kind="deadline"]');
  await flushRender(page);
  await expect(page.locator('#kind-legend button[data-kind="deadline"]')).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator('.cv-event[data-kind="deadline"]')).toHaveCount(0);
  expect(await page.locator(".cv-event").count()).toBeLessThan(before);
});
test("the room filter empties combined views, not only resource columns", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);

  // A combined view draws every room in one date column, so the core has no
  // resource column to drop: the events themselves have to leave the data it
  // is given. The list runs the same projection through another renderer.
  for (const [view, selector] of [
    ["week", ".cv-event"],
    ["list", ".cv-list-event"],
  ]) {
    await setView(page, view);
    await expect(page.locator(selector).first()).toBeVisible();
    const roomAIds = await page.evaluate(() =>
      /** @type {any} */ (document.querySelector("calendar-view")).events
        .filter((/** @type {any} */ event) => event.resourceId === "room-a")
        .map((/** @type {any} */ event) => event.id),
    );
    expect(roomAIds.length).toBeGreaterThan(0);

    await page.locator('#room-list input[data-room-id="room-a"]').uncheck();
    await flushRender(page);
    for (const id of roomAIds) {
      await expect(page.locator(`[data-event-id="${id}"]`)).toHaveCount(0);
    }
    await expect(page.locator(selector).first()).toBeVisible();

    // No room at all is no event. A filter that only removes columns would
    // leave the whole week on screen here.
    for (const id of ["room-b", "room-c"]) {
      await page.locator(`#room-list input[data-room-id="${id}"]`).uncheck();
    }
    await flushRender(page);
    await expect(page.locator(selector)).toHaveCount(0);

    for (const id of ["room-a", "room-b", "room-c"]) {
      await page.locator(`#room-list input[data-room-id="${id}"]`).check();
    }
    await flushRender(page);
  }
});
test("the room master toggle reads indeterminate, and no room is no verdict", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  const isIndeterminate = () =>
    page.evaluate(() => /** @type {HTMLInputElement} */ (document.getElementById("room-all")).indeterminate);

  // All three rooms start active: the master is checked, not indeterminate.
  await expect(page.locator("#room-all")).toBeChecked();
  expect(await isIndeterminate()).toBe(false);

  // One room off turns the master `indeterminate`; the demand stays 2/3.
  // Rooms are addressed by id: the list also carries group rows, and which
  // row sits at which index is not what this test is about.
  const rooms = await page.evaluate(() =>
    [...document.querySelectorAll("#room-list input[data-room-id]")].map(
      (input) => /** @type {HTMLElement} */ (input).dataset.roomId,
    ),
  );
  expect(rooms.length).toBe(3);
  await page.locator(`#room-list input[data-room-id="${rooms[2]}"]`).uncheck();
  await flushRender(page);
  await expect(page.locator("#room-summary")).toHaveText("2/3");
  await expect.poll(isIndeterminate).toBe(true);

  // No room at all: the mini-month must not read "none" as "full".
  await page.locator(`#room-list input[data-room-id="${rooms[0]}"]`).uncheck();
  await page.locator(`#room-list input[data-room-id="${rooms[1]}"]`).uncheck();
  await flushRender(page);
  await expect(page.locator("#room-summary")).toHaveText("0/3");
  await expect(page.locator(mini.verdict("full"))).toHaveCount(0);
  await expect(page.locator(mini.verdict("free"))).toHaveCount(0);
  await expect(page.locator(mini.verdict("neutral"))).toHaveCount(42);
  await expect(page.locator(mini.days).first()).toHaveAttribute("aria-label", /no rooms selected/);

  // One click on the master restores the whole fixture.
  await page.locator("#room-all").check();
  await flushRender(page);
  await expect(page.locator("#room-summary")).toHaveText("3/3");
  await expect(page.locator("#room-all")).toBeChecked();
});
test("a nearly-full day shows amber before it tips to red", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  const iso = openDayFrom(await anchorDate(page)).toString();
  // Every room 08:00-17:30 leaves half an hour: still bookable, but under
  // the `nearFullFreeMinutes` policy, so amber instead of red.
  await page.evaluate((day) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = ["room-a", "room-b", "room-c"].map((resourceId) => ({
      id: `near-${resourceId.split("-")[1]}`,
      start: `${day}T08:00:00[Europe/Brussels]`,
      end: `${day}T17:30:00[Europe/Brussels]`,
      resourceId,
    }));
  }, iso);
  await flushRender(page);
  expect(await miniVerdict(page, iso)).toBe("soon");
  // The amber verdict is named and shown next to its legend swatch. The
  // component builds the accessible name; `dateState.description` is the
  // half this shell contributes, so the marker is never colour-only.
  await expect(page.locator(mini.day(iso))).toHaveAttribute("aria-label", /nearly full/);
  await expect(page.locator("#mini-legend .is-warning")).toBeVisible();
  await expect(page.locator("#mini-legend")).toContainText(/nearly full/i);
  // A day fully covered in every room still outranks it: red is the
  // exhausted verdict.
  await page.evaluate((day) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = ["room-a", "room-b", "room-c"].map((resourceId) => ({
      id: `full-${resourceId.split("-")[1]}`,
      start: `${day}T08:00:00[Europe/Brussels]`,
      end: `${day}T18:00:00[Europe/Brussels]`,
      resourceId,
    }));
  }, iso);
  await flushRender(page);
  expect(await miniVerdict(page, iso)).toBe("full");
});
test("the mini month names its verdict in the accessible name", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await openPanel(page);
  // A closed Saturday is named closed.
  await expect(page.locator(mini.verdict("closed")).first()).toHaveAttribute("aria-label", /closed/);
  // An open day is named free, and the anchor names itself as the anchor.
  await expect(page.locator(mini.verdict("free")).first()).toHaveAttribute("aria-label", /free/);
  await expect(page.locator(mini.anchor)).toHaveAttribute("aria-label", /shown in the agenda$/);
  // Today keeps the component's own marker, which the anchor never borrows.
  await expect(page.locator('#mini td[aria-current="date"]')).toHaveCount(1);
  // The seeded fully-booked day, a week out, reads red aloud. Asserted last
  // because late in a month it falls outside the six-week mini grid and only
  // the navigation brings it into view.
  const fullIso = openDayFrom((await anchorDate(page)).add({ days: 6 })).toString();
  await gotoDate(page, fullIso);
  await expect(page.locator(mini.day(fullIso))).toHaveAttribute("aria-label", /fully booked/);
});
test("the live strip reports the visible range", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  // The shell counts every booking in range, time-grid and all-day alike.
  const shown = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const { start, end } = calendar.getVisibleRange();
    const from = start.toString();
    const to = end.toString();
    return /** @type {Array<{ start: unknown }>} */ (calendar.events).filter((item) => {
      const day = String(item.start).slice(0, 10);
      return day >= from && day < to;
    }).length;
  });
  await expect(page.locator("#cockpit")).toContainText(`${shown} bookings in view`);
  await expect(page.locator("#cockpit")).toContainText("3/3 rooms shown");
});
test("the activity log stays out of the way until it is asked for", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await expect(page.locator("#activity")).toBeHidden();
  const withoutLog = await page.evaluate(() => document.querySelector(".cv-scroller")?.clientHeight ?? 0);
  await page.click("#activity-toggle");
  await expect(page.locator("#activity")).toBeVisible();
  await expect(page.locator("#event-log li").first()).toContainText("shell ready");
  const withLog = await page.evaluate(() => document.querySelector(".cv-scroller")?.clientHeight ?? 0);
  expect(withLog).toBeLessThan(withoutLog);
  await page.click("#activity-close");
  await expect(page.locator("#activity")).toBeHidden();
});
test("flagged bookings carry an icon cluster, hidden when short", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  // Both states are on screen: a card with room prints its flags, a short one
  // drops the cluster instead of clipping it. Which booking carries which
  // flag is the fixture s business, not this test s.
  const clusters = await page.evaluate(() =>
    [...document.querySelectorAll(".cv-event .sc-icons")].map((node) => ({
      glyphs: node.querySelectorAll(".ti").length,
      shown: getComputedStyle(node).display !== "none",
    })),
  );
  expect(clusters.some((cluster) => cluster.shown && cluster.glyphs > 0)).toBe(true);
  expect(clusters.some((cluster) => !cluster.shown)).toBe(true);
  // List rows lead with the kind glyph.
  await setView(page, "list");
  await expect(page.locator(".sc-row .ti").first()).toBeVisible();
});
test("a hovered event gets an application tooltip with the dropped detail", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await gotoDate(page, openDayFrom((await anchorDate(page)).add({ days: 6 })));
  const card = page.locator('.cv-event[data-event-id="seed-full-room-a"]').first();
  const title = await card.locator(".sc-card strong span").textContent();
  await card.hover();
  await expect(page.locator("#event-tip")).toBeVisible();
  await expect(page.locator("#event-tip strong")).toHaveText(/** @type {string} */ (title ?? ""));
  await expect(page.locator("#event-tip")).toContainText("Seats");
  // No core hook is involved: the tooltip is keyed on `data-event-id`.
  await expect(page.locator("#event-tip")).toContainText("Locked by facilities");
  await page.locator(".sc-toolbar").hover();
  await expect(page.locator("#event-tip")).toBeHidden();
});

test("narrow tall cards wrap titles below icons in both skins", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await gotoDate(page, openDayFrom((await anchorDate(page)).add({ days: 6 })));
  await setView(page, "week");
  await page.evaluate(() =>
    /** @type {any} */ (document.querySelector("calendar-view")).updateEvent({
      id: "seed-full-room-a",
      title: "Fully booked for equipment maintenance",
    }),
  );
  await flushRender(page);
  const card = page.locator('.cv-event[data-event-id="seed-full-room-a"]').first();
  for (const skin of ["soft", "solid"]) {
    await page.evaluate((skin) => {
      document.documentElement.dataset.skin = skin;
    }, skin);
    const layout = await card.evaluate((node) => {
      const label = /** @type {HTMLElement} */ (node.querySelector(".sc-card strong span"));
      const glyph = /** @type {HTMLElement} */ (node.querySelector(".sc-card strong > .ti"));
      const content = /** @type {HTMLElement} */ (node.querySelector(".sc-card"));
      return {
        width: node.getBoundingClientRect().width,
        labelTop: label.getBoundingClientRect().top,
        glyphBottom: glyph.getBoundingClientRect().bottom,
        labelHeight: label.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(getComputedStyle(label).lineHeight),
        contentOffset: content.getBoundingClientRect().top - node.getBoundingClientRect().top,
        whiteSpace: getComputedStyle(label).whiteSpace,
      };
    });
    expect(layout.width).toBeLessThan(136);
    expect(layout.whiteSpace).toBe("normal");
    expect(layout.labelTop).toBeGreaterThanOrEqual(layout.glyphBottom);
    expect(layout.labelHeight).toBeGreaterThan(layout.lineHeight * 1.5);
    expect(layout.contentOffset).toBeLessThan(10);
  }
});

test("tall card tooltip arrow follows the hovered band and stays clear of corners", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await gotoDate(page, openDayFrom((await anchorDate(page)).add({ days: 6 })));
  await setView(page, "week");
  await page.evaluate(() =>
    /** @type {any} */ (document.querySelector("calendar-view")).scrollToTime("08:00"),
  );
  await flushRender(page);
  const card = page.locator('.cv-event[data-event-id="seed-full-room-a"]').first();
  for (const nearBottom of [false, true]) {
    await page.locator(".sc-toolbar").hover();
    await expect(page.locator("#event-tip")).toBeHidden();
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    const y = nearBottom ? Math.min(box.y + box.height - 30, 920) : box.y + 40;
    await page.mouse.move(box.x + box.width / 2, y);
    await expect(page.locator("#event-tip")).toBeVisible();
    const arrow = await page.locator("#event-tip").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const offset = Number.parseFloat(getComputedStyle(node, "::before").top);
      return {
        offset,
        height: rect.height,
        y: rect.y + offset,
        side: /** @type {HTMLElement} */ (node).dataset.placement,
      };
    });
    expect(arrow.side).toMatch(/^(right|left)/);
    expect(arrow.offset).toBeGreaterThanOrEqual(11);
    expect(arrow.offset).toBeLessThanOrEqual(arrow.height - 11);
    expect(Math.abs(arrow.y - y)).toBeLessThan(15);
  }
});
test("the tools shelf filters the catalog and pins rows without breaking them", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  await closePanel(page);
  await page.click("#tools-toggle");
  await expect(page.locator("#tools-menu")).toBeVisible();

  // Filtering hides non-matching rows and empties the sections they lived
  // in - here only the two rows whose label carries "now" remain.
  await page.fill("#tools-filter", "now");
  await expect(page.locator('[data-tool="now"]')).toBeVisible();
  await expect(page.locator("#source-menu li").first()).toBeHidden();
  await expect(page.locator("#tools-menu > section:not([hidden])")).toHaveCount(2);

  // Escape inside the search field clears the query first (a text field
  // swallows Esc by spec, so the platform cannot close the shelf from it),
  // and only the second press closes the menu. A reopened shelf starts bare.
  await page.keyboard.press("Escape");
  await expect(page.locator("#tools-filter")).toHaveValue("");
  await expect(page.locator("#tools-menu > section:not([hidden])")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.locator("#tools-menu")).toBeHidden();
  await page.click("#tools-toggle");
  await expect(page.locator("#tools-filter")).toHaveValue("");

  // Pinning moves a row to the pinned lane; a pinned option keeps working.
  const gridRows = await page.locator("#grid-menu li").count();
  await page.locator('#grid-menu li [aria-label^="Pin Week numbers"]').click();
  await expect(page.locator("#tools-pinned")).toBeVisible();
  await expect(page.locator("#tools-pinned-list .menu-item-text").first()).toHaveText("Week numbers");
  // One row left the catalog for the pinned lane - how many the catalog
  // holds is fixture size, not the contract under test.
  await expect(page.locator("#grid-menu li")).toHaveCount(gridRows - 1);
  await page.locator('#tools-pinned-list [data-grid="weeks"]').click();
  await flushRender(page);
  await expect(page.locator('#tools-pinned-list [data-grid="weeks"]')).toHaveAttribute(
    "aria-checked",
    "false",
  );

  // A pinned tool also escapes the menu: one icon above the calendar, with
  // the tool's name as its tooltip, firing the same row action.
  await expect(page.locator("#tools-pinned-bar")).toBeVisible();
  await expect(page.locator("#tools-pinned-bar .sc-pinned-tool")).toHaveCount(1);
  await expect(page.locator("#tools-pinned-bar .sc-pinned-tool")).toHaveAttribute(
    "aria-label",
    "Week numbers",
  );
  await page.locator("#tools-pinned-bar .sc-pinned-tool").click();
  await flushRender(page);
  await expect(page.locator('#tools-pinned-list [data-grid="weeks"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // The bar click light-dismissed the menu, but the dismissal lands on its
  // own task: `popovertarget` is a toggle, so clicking it while the menu is
  // still open closes it instead of reopening it, the unpin click never
  // reaches its row, and the strip below stays visible. Wait for both edges.
  await expect(page.locator("#tools-menu")).toBeHidden();
  await page.click("#tools-toggle");
  await expect(page.locator("#tools-menu")).toBeVisible();

  // Unpinning restores the row to its section home and hides the strip.
  await page.locator('#tools-pinned-list .sc-pin[aria-label^="Pin Week numbers"]').click();
  await expect(page.locator("#tools-pinned")).toBeHidden();
  await expect(page.locator("#tools-pinned-bar")).toBeHidden();
  await expect(page.locator("#grid-menu li")).toHaveCount(gridRows);
  await expect(page.locator('#grid-menu [data-grid="weeks"]')).toHaveAttribute("aria-checked", "true");
});
test("the side panel is a popover below 64rem and a column above it", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();
  const narrow = await page.evaluate(() => window.innerWidth < 1024);
  const popover = await page.evaluate(() => document.getElementById("sidebar")?.hasAttribute("popover"));
  expect(popover).toBe(narrow);
  if (!narrow) {
    await expect(page.locator("#sidebar")).toBeVisible();
    return;
  }
  await expect(page.locator("#sidebar")).toBeHidden();
  await page.click("#sidebar-toggle");
  await expect(page.locator("#sidebar")).toBeVisible();
  const drawer = await page.locator("#sidebar").boundingBox();
  expect(Math.round(drawer?.y ?? -1)).toBe(0);
  // Escape and light dismiss come from the platform, not from the shell.
  await page.keyboard.press("Escape");
  await expect(page.locator("#sidebar")).toBeHidden();
});
test("the two card skins are one attribute, and switching keeps the same cards", async ({ page }) => {
  await page.goto("/demo/showcase.html");
  await expect(page.locator(".cv-event").first()).toBeVisible();

  // Stamp a card: what matters is that the same node survives the switch.
  // The skin is a CSS concern end to end, so nothing the application put
  // on a card may be rebuilt or lost with it.
  const probe = page.locator(".cv-event").first();
  await probe.evaluate((node) => (node.dataset.skinProbe = "1"));
  const fill = () => probe.evaluate((node) => getComputedStyle(node).backgroundColor);

  await expect(page.locator("html")).toHaveAttribute("data-skin", "soft");
  const softFill = await fill();

  await page.click("#account-toggle");
  await page.click('#skin-chips [data-skin-value="solid"]');
  await expect(page.locator("html")).toHaveAttribute("data-skin", "solid");
  await expect(page.locator('#skin-chips [data-skin-value="solid"]')).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  await expect(probe).toHaveCount(1);
  // The attribute must drive a visible difference on the cards - what each
  // skin looks like is the stylesheet's business, not this suite's.
  expect(await fill()).not.toBe(softFill);
});
