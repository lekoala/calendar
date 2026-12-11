import { expect, test } from "@playwright/test";
import { openDemo } from "./fixture.js";

const TIMED = {
  start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
  end: "2026-09-03T10:00:00+02:00[Europe/Brussels]",
};
const ALL_DAY = { allDay: true, start: "2026-09-03", end: "2026-09-04" };

test("eventContent receives the configured view and concrete surface", async ({ page }) => {
  await openDemo(page, "basic");
  const pairs = await page.evaluate(
    async ({ timed, allDay }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      const flush = () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      /** @type {string[]} */
      const seen = [];
      calendar.configure({
        eventContent: (/** @type {any} */ info) => {
          seen.push(`${info.view}:${info.surface}`);
          return null;
        },
      });
      calendar.events = [
        { id: "timed", ...timed },
        { id: "civil", ...allDay },
      ];
      for (const view of ["day", "month", "list"]) {
        calendar.setView(view);
        await flush();
      }
      return [...new Set(seen)];
    },
    { timed: TIMED, allDay: ALL_DAY },
  );
  expect(pairs).toContain("day:timeGrid");
  expect(pairs).toContain("day:allDay");
  expect(pairs).toContain("month:month");
  expect(pairs).toContain("list:list");
});

test("non-event content hooks receive the configured view", async ({ page }) => {
  await openDemo(page, "resources");
  const entries = await page.evaluate(
    async ({ timed }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      const flush = () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      /** @type {string[]} */
      const seen = [];
      /** @param {string} name */
      const mark = (name) => (/** @type {any} */ info) => {
        seen.push(`${name}:${info.view}`);
        return null;
      };
      calendar.resources = [{ id: "resource-a", groupId: "group-a" }];
      calendar.resourceGroups = [{ id: "group-a" }];
      calendar.configure({
        listBackgrounds: true,
        monthEventLimit: 1,
        dayHeaderContent: mark("dayHeader"),
        resourceHeaderContent: mark("resourceHeader"),
        resourceGroupContent: mark("resourceGroup"),
        slotLabelContent: mark("slotLabel"),
        moreLinkContent: mark("moreLink"),
        backgroundContent: mark("background"),
      });
      calendar.events = [
        { id: "first", ...timed },
        { id: "second", ...timed },
      ];
      calendar.backgrounds = [{ id: "background", ...timed }];
      for (const view of ["resourceDay", "month", "list"]) {
        calendar.setView(view);
        await flush();
      }
      return [...new Set(seen)];
    },
    { timed: TIMED },
  );
  expect(entries).toEqual(
    expect.arrayContaining([
      "dayHeader:resourceDay",
      "dayHeader:list",
      "resourceHeader:resourceDay",
      "resourceGroup:resourceDay",
      "slotLabel:resourceDay",
      "moreLink:month",
      "background:list",
    ]),
  );
});

test("the combined source publishes events, backgrounds and resources atomically", async ({ page }) => {
  await openDemo(page, "resources");
  const outcome = await page.evaluate(
    async ({ timed }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      const flush = () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      let calls = 0;
      /** @type {unknown} */
      let query;
      calendar.resources = [{ id: "a" }, { id: "b" }];
      calendar.setView("resourceDay");
      calendar.configure({
        source: async (/** @type {any} */ scope) => {
          calls += 1;
          query = { start: String(scope.start), end: String(scope.end), resourceIds: scope.resourceIds };
          return {
            events: [{ id: "source-event", resourceId: "room-b", ...timed }],
            backgrounds: [{ id: "source-background", resourceId: "room-b", ...timed }],
            resources: [
              { id: "room-a", title: "Room A" },
              { id: "room-b", title: "Room B" },
            ],
          };
        },
      });
      await calendar.refetchEvents();
      await flush();
      return {
        calls,
        query,
        busy: calendar.hasAttribute("aria-busy"),
        events: calendar.events.map((/** @type {any} */ event) => event.id),
        backgrounds: calendar.backgrounds.map((/** @type {any} */ background) => background.id),
        resources: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      };
    },
    { timed: TIMED },
  );
  expect(outcome).toEqual({
    calls: 1,
    query: { start: "2026-09-03", end: "2026-09-04", resourceIds: ["a", "b"] },
    busy: false,
    events: ["source-event"],
    backgrounds: ["source-background"],
    resources: ["room-a", "room-b"],
  });
});

test("successive combined-source responses can narrow then broaden resources", async ({ page }) => {
  await openDemo(page, "resources");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const flush = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    let filter = "room-b";
    /** @type {string[][]} */
    const queriedResourceIds = [];
    calendar.resources = [{ id: "room-a" }, { id: "room-b" }, { id: "room-c" }];
    calendar.setView("resourceDay");
    calendar.configure({
      source: async (/** @type {any} */ scope) => {
        queriedResourceIds.push([...scope.resourceIds]);
        const ids = filter === "all" ? ["room-a", "room-b", "room-c"] : [filter];
        return {
          events: [],
          resources: ids.map((id) => ({ id, title: id })),
        };
      },
    });

    await calendar.refetchEvents();
    await flush();
    const narrowed = calendar.resources.map((/** @type {any} */ resource) => resource.id);
    filter = "all";
    await calendar.refetchEvents();
    await flush();
    return {
      narrowed,
      broadened: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      queriedResourceIds,
    };
  });
  expect(outcome).toEqual({
    narrowed: ["room-b"],
    broadened: ["room-a", "room-b", "room-c"],
    queriedResourceIds: [["room-a", "room-b", "room-c"], ["room-b"]],
  });
});

test("an invalid combined source payload publishes no partial collection", async ({ page }) => {
  await openDemo(page, "resources");
  const outcome = await page.evaluate(
    async ({ timed }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      calendar.events = [{ id: "kept-event", ...timed }];
      calendar.backgrounds = [{ id: "kept-background", ...timed }];
      calendar.resources = [{ id: "kept-resource" }];
      let errors = 0;
      calendar.addEventListener("calendar:loaderror", () => {
        errors += 1;
      });
      calendar.configure({
        source: async () => ({
          events: [{ id: "missing-range" }],
          backgrounds: [{ id: "new-background", ...timed }],
          resources: [{ id: "new-resource" }],
        }),
      });
      await calendar.refetchEvents();
      return {
        errors,
        events: calendar.events.map((/** @type {any} */ event) => event.id),
        backgrounds: calendar.backgrounds.map((/** @type {any} */ background) => background.id),
        resources: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      };
    },
    { timed: TIMED },
  );
  expect(outcome).toEqual({
    errors: 1,
    events: ["kept-event"],
    backgrounds: ["kept-background"],
    resources: ["kept-resource"],
  });
});

test("invalid combined source failures are load errors", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    let errors = 0;
    calendar.addEventListener("calendar:loaderror", () => {
      errors += 1;
    });
    calendar.configure({
      source: () => {
        throw new Error("unavailable");
      },
    });
    await calendar.refetchEvents();
    calendar.configure({ source: async () => null });
    await calendar.refetchEvents();
    return { errors, busy: calendar.hasAttribute("aria-busy") };
  });
  expect(outcome).toEqual({ errors: 2, busy: false });
});

test("setData validates the whole snapshot before publishing it", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(
    ({ timed }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      calendar.setData({
        events: [{ id: "event", ...timed }],
        backgrounds: [{ id: "background", ...timed }],
        resources: [{ id: "resource" }],
      });
      let error = null;
      try {
        calendar.setData({
          events: [{ id: "new-event", ...timed }],
          backgrounds: [{ id: "broken-background" }],
          resources: [{ id: "new-resource" }],
        });
      } catch (caught) {
        error = caught instanceof Error ? caught.constructor.name : String(caught);
      }
      return {
        error,
        events: calendar.events.map((/** @type {any} */ event) => event.id),
        backgrounds: calendar.backgrounds.map((/** @type {any} */ background) => background.id),
        resources: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      };
    },
    { timed: TIMED },
  );
  expect(outcome).toEqual({
    error: "TypeError",
    events: ["event"],
    backgrounds: ["background"],
    resources: ["resource"],
  });
});

test("setData distinguishes absent, empty and undefined collections", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(
    ({ timed }) => {
      const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
      calendar.setData({
        events: [{ id: "event", ...timed }],
        backgrounds: [{ id: "background", ...timed }],
        resources: [{ id: "resource" }],
      });
      calendar.setData({ events: [] });
      const afterEmpty = {
        events: calendar.events.map((/** @type {any} */ event) => event.id),
        backgrounds: calendar.backgrounds.map((/** @type {any} */ background) => background.id),
        resources: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      };
      let error = null;
      try {
        calendar.setData({ events: undefined });
      } catch (caught) {
        error = caught instanceof Error ? caught.constructor.name : String(caught);
      }
      return {
        afterEmpty,
        error,
        backgrounds: calendar.backgrounds.map((/** @type {any} */ background) => background.id),
        resources: calendar.resources.map((/** @type {any} */ resource) => resource.id),
      };
    },
    { timed: TIMED },
  );
  expect(outcome).toEqual({
    afterEmpty: { events: [], backgrounds: ["background"], resources: ["resource"] },
    error: "TypeError",
    backgrounds: ["background"],
    resources: ["resource"],
  });
});

test("calendar:render fires after internal post-render work", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.createElement("calendar-view"));
    const observed = { scrollTop: null, finalScrollTop: null };
    calendar.addEventListener(
      "calendar:render",
      () => {
        observed.scrollTop = calendar.querySelector(".cv-scroller")?.scrollTop ?? null;
      },
      { once: true },
    );
    document.body.append(calendar);
    calendar.scrollToTime("10:00");
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    observed.finalScrollTop = calendar.querySelector(".cv-scroller")?.scrollTop ?? null;
    calendar.remove();
    return observed;
  });
  expect(outcome.scrollTop).toBeGreaterThan(0);
  expect(outcome.finalScrollTop).toBe(outcome.scrollTop);
});

test("a combined source can replace cleared legacy sources", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    let sourceCalls = 0;
    let legacyCalls = 0;
    const source = async () => {
      sourceCalls += 1;
      return { events: [] };
    };
    const legacy = async () => {
      legacyCalls += 1;
      return [];
    };
    calendar.configure({ eventSource: legacy, backgroundSource: legacy });
    let error = null;
    try {
      calendar.configure({ source, eventSource: undefined, backgroundSource: undefined });
    } catch (caught) {
      error = caught instanceof Error ? caught.constructor.name : String(caught);
    }
    await calendar.refetchEvents();
    return { error, sourceCalls, legacyCalls };
  });
  expect(outcome).toEqual({ error: null, sourceCalls: 1, legacyCalls: 0 });
});

test("the combined source is mutually exclusive with legacy sources", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    /** @type {string[]} */
    const errors = [];
    const attempt = (/** @type {() => void} */ run) => {
      try {
        run();
      } catch (error) {
        errors.push(error instanceof Error ? error.constructor.name : String(error));
      }
    };
    let sourceCalls = 0;
    let legacyCalls = 0;
    const source = async () => {
      sourceCalls += 1;
      return { events: [] };
    };
    const legacy = async () => {
      legacyCalls += 1;
      return [];
    };
    attempt(() => calendar.configure({ source, eventSource: legacy }));
    calendar.configure({ source });
    attempt(() => calendar.configure({ eventSource: legacy }));
    await calendar.refetchEvents();
    return { errors, sourceCalls, legacyCalls };
  });
  expect(outcome).toEqual({ errors: ["TypeError", "TypeError"], sourceCalls: 1, legacyCalls: 0 });
});
