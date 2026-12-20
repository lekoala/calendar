import { expect, test } from "@playwright/test";
import { openDemo } from "./fixture.js";

/**
 * Page-owned scroll mode and sticky header offset: a long document-flow
 * calendar hands scrolling to the page (or nearest ancestor scrollport),
 * keeps sticky headers below an application topbar, and still honours
 * `scrollToTime()` and pointer autoscroll.
 *
 * @param {import("@playwright/test").Page} page
 */
function flushRender(page) {
  return page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

test("scroll: page hands scrolling to the page and restores internal mode on reconfigure", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.setView("day");
    calendar.configure({ scroll: "page", pxPerMinute: 2.5 });
  });
  await flushRender(page);

  const pageMode = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const scroller = /** @type {HTMLElement} */ (calendar.querySelector(".cv-scroller"));
    const style = getComputedStyle(scroller);
    window.scrollTo(0, 0);
    const contentTop = window.scrollY + scroller.getBoundingClientRect().top;
    const returned = calendar.scrollToTime("10:00");
    return {
      className: scroller.className,
      overflow: style.overflow,
      maxHeight: style.maxHeight,
      pageScrollable: document.documentElement.scrollHeight > window.innerHeight,
      returned,
      scrollerScrollTop: scroller.scrollTop,
      scrollY: window.scrollY,
      expectedY: contentTop + 300,
    };
  });
  expect(pageMode.className).toBe("cv-scroller cv-scroller-page");
  expect(pageMode.overflow).toBe("visible");
  expect(pageMode.maxHeight).toBe("none");
  expect(pageMode.pageScrollable).toBe(true);
  expect(pageMode.returned).toBe(300);
  expect(pageMode.scrollerScrollTop).toBe(0);
  expect(Math.abs(pageMode.scrollY - pageMode.expectedY)).toBeLessThan(2);

  await page.evaluate(() => {
    /** @type {any} */ (document.querySelector("calendar-view")).configure({ scroll: "internal" });
  });
  await flushRender(page);
  const internalMode = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const scroller = /** @type {HTMLElement} */ (calendar.querySelector(".cv-scroller"));
    const style = getComputedStyle(scroller);
    window.scrollTo(0, 0);
    const returned = calendar.scrollToTime("10:00");
    return {
      className: scroller.className,
      overflow: style.overflow,
      maxHeight: style.maxHeight,
      returned,
      scrollerScrollTop: scroller.scrollTop,
      scrollY: window.scrollY,
    };
  });
  expect(internalMode.className).toBe("cv-scroller");
  expect(internalMode.overflow).toBe("auto");
  expect(Number.parseFloat(internalMode.maxHeight)).toBeCloseTo(480 * 0.7, 0);
  expect(internalMode.returned).toBe(300);
  expect(internalMode.scrollerScrollTop).toBe(300);
  expect(internalMode.scrollY).toBe(0);
  await expect(page.locator(".cv-scroller")).not.toHaveClass(/cv-scroller-page/);
});

test("page scroll mode follows the nearest ancestor scrollport for scrollToTime", async ({ page }) => {
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const panel = document.createElement("div");
    panel.id = "panel";
    panel.style.cssText = "height: 260px; width: 900px; overflow: auto; margin: 0;";
    const spacer = document.createElement("div");
    spacer.style.height = "40px";
    panel.append(spacer);

    const calendar = /** @type {any} */ (document.createElement("calendar-view"));
    calendar.id = "panel-cal";
    calendar.setAttribute("view", "day");
    calendar.setAttribute("date", "2026-09-03");
    calendar.configure({
      timeZone: "Europe/Brussels",
      scroll: "page",
      pxPerMinute: 2,
      slotLabelInterval: 60,
    });
    panel.append(calendar);
    document.body.prepend(panel);
  });
  await flushRender(page);
  await flushRender(page);

  const result = await page.evaluate(() => {
    const panel = /** @type {HTMLElement} */ (document.getElementById("panel"));
    const calendar = /** @type {any} */ (document.getElementById("panel-cal"));
    const scroller = /** @type {HTMLElement} */ (calendar.querySelector(".cv-scroller"));
    panel.scrollTop = 0;
    const startTop =
      panel.scrollTop +
      scroller.getBoundingClientRect().top -
      (panel.getBoundingClientRect().top + panel.clientTop);
    const returned = calendar.scrollToTime("10:00");
    return {
      returned,
      startTop,
      scrollTop: panel.scrollTop,
      expected: startTop + 240,
      windowY: window.scrollY,
    };
  });
  expect(result.startTop).toBe(40);
  expect(result.returned).toBe(240);
  expect(Math.abs(result.scrollTop - result.expected)).toBeLessThan(2);
  expect(result.windowY).toBe(0);
});

test("--calendar-sticky-top offsets group, resource and day headers in page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.createElement("calendar-view"));
    calendar.id = "pin";
    calendar.style.setProperty("--calendar-sticky-top", "37px");
    calendar.setAttribute("view", "resourceThreeDays");
    calendar.setAttribute("date", "2026-09-03");
    calendar.configure({ timeZone: "Europe/Brussels", scroll: "page", pxPerMinute: 3 });
    calendar.resources = [
      { id: "r1", title: "Room 1", groupId: "g1" },
      { id: "r2", title: "Room 2", groupId: "g1" },
    ];
    calendar.resourceGroups = [{ id: "g1", title: "Suite" }];
    document.body.append(calendar);
  });
  await flushRender(page);
  await flushRender(page);

  const measured = await page.evaluate(async () => {
    const calendar = /** @type {HTMLElement} */ (document.getElementById("pin"));
    const group = /** @type {HTMLElement} */ (calendar.querySelector(".cv-group-row"));
    const resource = /** @type {HTMLElement} */ (calendar.querySelector(".cv-resource-row"));
    const dayHeader = /** @type {HTMLElement} */ (calendar.querySelector(".cv-day-header"));
    const groupHeight = group.getBoundingClientRect().height;
    const resourceHeight = resource.getBoundingClientRect().height;
    const computed = {
      group: getComputedStyle(group).top,
      resource: getComputedStyle(resource).top,
      day: getComputedStyle(dayHeader).top,
    };
    const top = window.scrollY + calendar.getBoundingClientRect().top;
    window.scrollTo(0, top + 500);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return {
      computed,
      groupHeight,
      resourceHeight,
      pinned: {
        group: group.getBoundingClientRect().top,
        resource: resource.getBoundingClientRect().top,
        day: dayHeader.getBoundingClientRect().top,
      },
    };
  });
  expect(measured.computed.group).toBe("37px");
  expect(Number.parseFloat(measured.computed.resource)).toBeCloseTo(37 + measured.groupHeight, 1);
  expect(Number.parseFloat(measured.computed.day)).toBeCloseTo(
    37 + measured.groupHeight + measured.resourceHeight,
    1,
  );
  expect(measured.pinned.group).toBeCloseTo(37, 1);
  expect(measured.pinned.resource).toBeCloseTo(37 + measured.groupHeight, 1);
  expect(measured.pinned.day).toBeCloseTo(37 + measured.groupHeight + measured.resourceHeight, 1);
});

test("a stationary drag in page scroll mode autoscrolls the window", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.setView("day");
    calendar.configure({ scroll: "page", pxPerMinute: 3 });
    const top = window.scrollY + calendar.getBoundingClientRect().top;
    // 08:00 starts at the scroller top; 09:00 is 180px lower.
    window.scrollTo(0, top + 50);
  });
  await flushRender(page);

  const card = page.locator('[data-event-id="a"]');
  const box = await card.boundingBox();
  if (!box) throw new Error("expected the event card to be laid out");
  const beforeY = await page.evaluate(() => window.scrollY);
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 2);
  await page.mouse.down();
  // Park the pointer inside the viewport's bottom autoscroll band.
  await page.mouse.move(x, 480 - 20, { steps: 6 });
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 })
    .toBeGreaterThan(beforeY + 40);
  await page.mouse.up();
});

test("scrollToTime and reveal land below --calendar-sticky-top in page mode", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.style.setProperty("--calendar-sticky-top", "37px");
    calendar.setView("day");
    calendar.configure({ scroll: "page", pxPerMinute: 3 });
  });
  await flushRender(page);

  const timed = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const scroller = /** @type {HTMLElement} */ (calendar.querySelector(".cv-scroller"));
    window.scrollTo(0, 0);
    const contentTop = scroller.getBoundingClientRect().top;
    const returned = calendar.scrollToTime("10:00");
    return { returned, scrollY: window.scrollY, expectedY: contentTop + 360 - 37 };
  });
  expect(timed.returned).toBe(360);
  expect(Math.abs(timed.scrollY - timed.expectedY)).toBeLessThan(2);

  // Reveal from far below: the event starts at 09:00 and must land under the
  // pinned header stack, not behind it just because it is inside the viewport.
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    /** @type {any} */ (document.querySelector("calendar-view")).revealEvent("a");
  });
  await flushRender(page);
  const revealed = await page.evaluate(() => {
    const header = /** @type {HTMLElement} */ (
      document.querySelector(".cv-day-header")
    ).getBoundingClientRect();
    const card = /** @type {HTMLElement} */ (
      document.querySelector('[data-event-id="a"]')
    ).getBoundingClientRect();
    return {
      headerTop: header.top,
      headerBottom: header.bottom,
      cardTop: card.top,
      cardBottom: card.bottom,
      viewport: window.innerHeight,
    };
  });
  expect(revealed.headerTop).toBeCloseTo(37, 1);
  expect(revealed.cardTop).toBeGreaterThanOrEqual(revealed.headerBottom - 1);
  expect(revealed.cardBottom).toBeLessThanOrEqual(revealed.viewport);
});

test("full render in page mode keeps a deeply scrolled window position", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.setView("day");
    calendar.configure({
      scroll: "page",
      pxPerMinute: 3,
      // Reading layout from a hook forces the browser to evaluate geometry
      // while the replacement tree is being built.
      slotLabelContent: () => {
        document.body.getBoundingClientRect();
        return null;
      },
    });
  });
  await flushRender(page);

  const before = await page.evaluate(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.min(900, max - 50));
    return window.scrollY;
  });
  expect(before).toBeGreaterThan(500);

  await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    await calendar.next();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const after = await page.evaluate(() => ({
    scrollY: window.scrollY,
    date: document.querySelector(".cv-day")?.getAttribute("data-date"),
  }));
  expect(after.date).toBe("2026-09-04");
  expect(after.scrollY).toBe(before);
});

test("page scroll mode treats a scrolling body as the scroll owner", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const root = document.documentElement;
    root.style.overflow = "hidden";
    root.style.height = "100%";
    document.body.style.overflow = "auto";
    document.body.style.height = "100%";
    document.body.style.padding = "0";
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.style.setProperty("--calendar-sticky-top", "21px");
    calendar.setView("day");
    calendar.configure({ scroll: "page", pxPerMinute: 2.5 });
  });
  await flushRender(page);

  const measured = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const scroller = /** @type {HTMLElement} */ (calendar.querySelector(".cv-scroller"));
    const body = document.body;
    body.scrollTop = 0;
    const contentTop =
      body.scrollTop +
      scroller.getBoundingClientRect().top -
      (body.getBoundingClientRect().top + body.clientTop);
    const returned = calendar.scrollToTime("10:00");
    const header = /** @type {HTMLElement} */ (
      calendar.querySelector(".cv-day-header")
    ).getBoundingClientRect();
    return {
      bodyScrollable: body.scrollHeight > body.clientHeight,
      bodyScrollTop: body.scrollTop,
      expected: contentTop + 300 - 21,
      returned,
      headerTop: header.top,
      windowY: window.scrollY,
    };
  });
  expect(measured.bodyScrollable).toBe(true);
  expect(measured.returned).toBe(300);
  expect(measured.bodyScrollTop).toBeGreaterThan(0);
  expect(Math.abs(measured.bodyScrollTop - measured.expected)).toBeLessThan(2);
  expect(measured.headerTop).toBeCloseTo(21, 1);
  expect(measured.windowY).toBe(0);
});

test("a stationary drag in page scroll mode follows an ancestor scrollport", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const panel = document.createElement("div");
    panel.id = "drag-panel";
    panel.style.cssText = "height: 260px; width: 900px; overflow: auto; margin: 0;";
    const spacer = document.createElement("div");
    spacer.style.height = "80px";
    panel.append(spacer);

    const calendar = /** @type {any} */ (document.createElement("calendar-view"));
    calendar.id = "drag-cal";
    calendar.setAttribute("view", "day");
    calendar.setAttribute("date", "2026-09-03");
    calendar.configure({ timeZone: "Europe/Brussels", scroll: "page", pxPerMinute: 3 });
    calendar.events = [
      {
        id: "drag",
        title: "Drag me",
        start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
        end: "2026-09-03T10:00:00+02:00[Europe/Brussels]",
      },
    ];
    panel.append(calendar);
    document.body.prepend(panel);
  });
  await flushRender(page);
  await flushRender(page);

  const panel = page.locator("#drag-panel");
  const panelBox = await panel.boundingBox();
  if (!panelBox) throw new Error("expected the panel to be laid out");
  await page.evaluate(() => {
    /** @type {HTMLElement} */ (document.getElementById("drag-panel")).scrollTop = 200;
  });
  const before = await page.evaluate(
    () => /** @type {HTMLElement} */ (document.getElementById("drag-panel")).scrollTop,
  );
  const card = page.locator('#drag-cal [data-event-id="drag"]');
  const box = await card.boundingBox();
  if (!box) throw new Error("expected the dragged card to be laid out");
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 2);
  await page.mouse.down();
  // Park the pointer inside the panel's bottom autoscroll band.
  await page.mouse.move(x, panelBox.y + panelBox.height - 18, { steps: 6 });
  await expect
    .poll(
      () => page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById("drag-panel")).scrollTop),
      {
        timeout: 8000,
      },
    )
    .toBeGreaterThan(before + 40);
  await page.keyboard.press("Escape");
  await page.mouse.up();
});

test("external placement autoscrolls the window in page scroll mode", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await openDemo(page, "basic");
  await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.setView("day");
    calendar.configure({ scroll: "page", pxPerMinute: 3 });

    const source = document.createElement("button");
    source.id = "ext-src";
    source.textContent = "New block";
    source.style.cssText = "position: fixed; top: 8px; left: 8px; z-index: 100;";
    document.body.append(source);
    calendar.addExternalDrop(source, { id: "ext" }, { duration: 30, title: "External event" });

    window.scrollTo(0, window.scrollY + calendar.getBoundingClientRect().top + 40);
  });
  await flushRender(page);

  const sourceBox = await page.locator("#ext-src").boundingBox();
  if (!sourceBox) throw new Error("expected the external source to be laid out");
  const beforeY = await page.evaluate(() => window.scrollY);
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(550, 480 - 20, { steps: 8 });
  await expect(page.locator(".cv-external-ghost")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 })
    .toBeGreaterThan(beforeY + 40);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".cv-external-ghost")).toHaveCount(0);
});
