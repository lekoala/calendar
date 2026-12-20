import { expect, test } from "@playwright/test";
import { openDemo } from "./fixture.js";

/**
 * Entry-contract guarantees: configuration and collection setters validate
 * synchronously and atomically, so a rejected payload never replaces valid
 * state, and the axis hook reports the exclusive end of day honestly.
 */

const TIMED = {
  start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
  end: "2026-09-03T10:00:00+02:00[Europe/Brussels]",
};

test("configure rejects invalid values synchronously and keeps the running config", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async (timed) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = [{ id: "kept", title: "Kept", ...timed }];
    const flush = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    /** Axis label positions are the observable readout of `pxPerMinute`. */
    const tops = () =>
      [...calendar.querySelectorAll(".cv-axis-label")].map(
        (/** @type {HTMLElement} */ label) => label.style.top,
      );
    // Baseline: a *valid* configure applies a known geometry.
    calendar.configure({ pxPerMinute: 2 });
    await flush();
    const before = tops();
    /** @type {string[]} */
    const errors = [];
    const attempt = (/** @type {() => void} */ run) => {
      try {
        run();
      } catch (error) {
        errors.push(error instanceof Error ? error.constructor.name : String(error));
      }
    };
    attempt(() => calendar.configure({ pxPerMinute: 0 }));
    attempt(() => calendar.configure({ pxPerMinute: Number.NaN }));
    attempt(() => calendar.configure({ snapDuration: { months: 1 } }));
    attempt(() => calendar.configure({ dayCount: 0 }));
    attempt(() => calendar.configure({ monthEventLimit: -1 }));
    attempt(() => calendar.configure({ timeZone: "Not/AZone" }));
    attempt(() => calendar.configure({ source: "not-a-function" }));
    attempt(() => calendar.configure({ eventContent: "not-a-function" }));
    // Renders are rAF-queued: only after flushing does a config that was
    // merged before throwing become visible. It must not be.
    await flush();
    const afterFailures = tops();
    // And a valid configure still applies afterwards.
    calendar.configure({ pxPerMinute: 1 });
    await flush();
    return {
      errors,
      kept: calendar.events.map((/** @type {any} */ event) => event.id),
      before,
      afterFailures,
      afterValid: tops(),
    };
  }, TIMED);
  expect(outcome.errors).toEqual(Array(8).fill("TypeError"));
  expect(outcome.kept).toEqual(["kept"]);
  expect(outcome.before.length).toBeGreaterThan(1);
  expect(outcome.afterFailures).toEqual(outcome.before);
  expect(outcome.afterValid).not.toEqual(outcome.before);
});

test("collection setters are atomic and reject duplicate ids after normalization", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate((timed) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = [{ id: "one", title: "One", ...timed }];
    /** @type {string[]} */
    const errors = [];
    const attempt = (/** @type {() => void} */ run) => {
      try {
        run();
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    };
    attempt(() => calendar.addEvent({ id: "one", title: "Dupe", ...timed }));
    attempt(() => {
      calendar.events = [
        { id: "two", ...timed },
        { id: "two", ...timed },
      ];
    });
    attempt(() => {
      calendar.events = { id: "single", ...timed };
    });
    calendar.addEvent({ id: 42, title: "Numeric", ...timed });
    attempt(() => calendar.addEvent({ id: "42", title: "Dupe numeric", ...timed }));
    return {
      errors,
      ids: calendar.events.map((/** @type {any} */ event) => event.id),
      numeric: calendar.getEventById("42")?.title ?? null,
    };
  }, TIMED);
  expect(outcome.ids).toEqual(["one", "42"]);
  expect(outcome.numeric).toBe("Numeric");
  expect(outcome.errors).toHaveLength(4);
  expect(outcome.errors[0]).toContain('Duplicate Event id "one"');
  expect(outcome.errors[1]).toContain('Duplicate Event id "two"');
  expect(outcome.errors[2]).toContain("collection must be an array");
  expect(outcome.errors[3]).toContain('Duplicate Event id "42"');
});

test("the date setter throws synchronously instead of rejecting gotoDate", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const before = calendar.date.toString();
    let caught = null;
    try {
      calendar.date = "not-a-date";
    } catch (error) {
      caught = error instanceof Error ? error.constructor.name : String(error);
    }
    return { caught, before, after: calendar.date.toString() };
  });
  expect(outcome.caught).not.toBeNull();
  expect(outcome.after).toBe(outcome.before);
});

test("a malformed source payload fires loaderror and preserves current events", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async (timed) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = [{ id: "kept", title: "Kept", ...timed }];
    let loadErrors = 0;
    calendar.addEventListener("calendar:loaderror", () => {
      loadErrors += 1;
    });
    // A non-array collection must not silently clear state.
    calendar.configure({ source: async () => ({ events: /** @type {any} */ ({ id: "single", ...timed }) }) });
    await calendar.refetch();
    // Duplicate ids inside a source payload are rejected the same way.
    calendar.configure({
      source: async () => ({
        events: [
          { id: "dup", ...timed },
          { id: "dup", ...timed },
        ],
      }),
    });
    await calendar.refetch();
    // A source that forgets its return value is a load error, not an empty
    // result: null/undefined must never clear current events. (Assigning
    // `calendar.events = null` directly is the intentional clear.)
    calendar.configure({ source: async () => /** @type {any} */ (null) });
    await calendar.refetch();
    calendar.configure({ source: async () => /** @type {any} */ (undefined) });
    await calendar.refetch();
    // Both collections normalize before either publishes: a valid empty
    // events payload must not land when the background payload is invalid.
    calendar.configure({
      source: async () => ({ events: [], backgrounds: /** @type {any} */ (null) }),
    });
    await calendar.refetch();
    return { loadErrors, ids: calendar.events.map((/** @type {any} */ event) => event.id) };
  }, TIMED);
  expect(outcome.loadErrors).toBe(5);
  expect(outcome.ids).toEqual(["kept"]);
});

test("configure rejects coerced values and fractional-minute durations", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(() => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    /** @type {string[]} */
    const errors = [];
    const attempt = (/** @type {string} */ label, /** @type {() => void} */ run) => {
      try {
        run();
        errors.push(`${label}:accepted`);
      } catch (error) {
        errors.push(`${label}:${error instanceof Error ? error.constructor.name : String(error)}`);
      }
    };
    // No implicit coercion on the JavaScript surface: attributes parse
    // strings, the API takes real numbers and booleans.
    attempt("pxPerMinute:true", () => calendar.configure({ pxPerMinute: true }));
    attempt("dayCount:string", () => calendar.configure({ dayCount: "7" }));
    attempt("firstDay:empty", () => calendar.configure({ firstDay: "" }));
    attempt("hiddenDays:null-entry", () => calendar.configure({ hiddenDays: [null] }));
    attempt("editable:string", () => calendar.configure({ editable: "yes" }));
    attempt("allDaySlot:number", () => calendar.configure({ allDaySlot: 1 }));
    attempt("listBackgrounds:string", () => calendar.configure({ listBackgrounds: "all" }));
    attempt("scroll:window", () => calendar.configure({ scroll: "window" }));
    attempt("scroll:boolean", () => calendar.configure({ scroll: true }));
    attempt("cornerContent:string", () => calendar.configure({ cornerContent: "not-a-function" }));
    // Durations must be whole minutes: every consumer adds `{ minutes }`
    // fields, which Temporal requires to be integers.
    attempt("snapDuration:1.5min", () => calendar.configure({ snapDuration: { minutes: 1.5 } }));
    attempt("snapDuration:90s", () => calendar.configure({ snapDuration: { seconds: 90 } }));
    attempt("defaultDuration:0", () => calendar.configure({ defaultTimedEventDuration: { minutes: 0 } }));
    // A malformed BCP 47 tag fails here, not as a RangeError mid-render.
    // Blank stays valid: it means "no locale" (the runtime default).
    attempt("locale:malformed", () => calendar.configure({ locale: "not_a_locale" }));
    attempt("locale:underscore", () => calendar.configure({ locale: "en_US" }));
    attempt("locale:blank", () => calendar.configure({ locale: "" }));
    attempt("locale:fr-BE", () => calendar.configure({ locale: "fr-BE" }));
    attempt("snapDuration:15min", () => calendar.configure({ snapDuration: { minutes: 15 } }));
    attempt("dayCount:7", () => calendar.configure({ dayCount: 7 }));
    attempt("scroll:page", () => calendar.configure({ scroll: "page" }));
    attempt("scroll:null", () => calendar.configure({ scroll: null }));
    return errors;
  });
  expect(outcome).toEqual([
    "pxPerMinute:true:TypeError",
    "dayCount:string:TypeError",
    "firstDay:empty:TypeError",
    "hiddenDays:null-entry:TypeError",
    "editable:string:TypeError",
    "allDaySlot:number:TypeError",
    "listBackgrounds:string:TypeError",
    "scroll:window:TypeError",
    "scroll:boolean:TypeError",
    "cornerContent:string:TypeError",
    "snapDuration:1.5min:TypeError",
    "snapDuration:90s:TypeError",
    "defaultDuration:0:TypeError",
    "locale:malformed:TypeError",
    "locale:underscore:TypeError",
    "locale:blank:accepted",
    "locale:fr-BE:accepted",
    "snapDuration:15min:accepted",
    "dayCount:7:accepted",
    "scroll:page:accepted",
    "scroll:null:accepted",
  ]);
});

test("an armed long-press never fires after its node is replaced by an incremental update", async ({
  page,
}) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate(async () => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    const node = /** @type {HTMLElement | null} */ (calendar.querySelector(".cv-event"));
    if (!node) return { found: false, oldDisconnected: false, contextMenus: 0 };
    let contextMenus = 0;
    calendar.addEventListener("calendar:eventcontextmenu", () => {
      contextMenus += 1;
    });
    node.dispatchEvent(
      new PointerEvent("pointerdown", {
        pointerType: "touch",
        button: 0,
        pointerId: 7,
        bubbles: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    // Replacing the event reconciles the timed node away (removeTimedNode)
    // while the 550ms long-press timer is still pending.
    calendar.updateEvent({ id: node.dataset.eventId, title: "Replaced" });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const oldDisconnected = !node.isConnected;
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { found: true, oldDisconnected, contextMenus };
  });
  expect(outcome.found).toBe(true);
  expect(outcome.oldDisconnected).toBe(true);
  expect(outcome.contextMenus).toBe(0);
});

test("getEventOverlaps normalizes numeric resourceIds", async ({ page }) => {
  await openDemo(page, "basic");
  const outcome = await page.evaluate((timed) => {
    const calendar = /** @type {any} */ (document.querySelector("calendar-view"));
    calendar.events = [{ id: "a", title: "A", resourceId: 42, ...timed }];
    const hits = calendar.getEventOverlaps({ start: timed.start, end: timed.end }, { resourceIds: [42] });
    return hits.map((/** @type {any} */ event) => event.id);
  }, TIMED);
  expect(outcome).toEqual(["a"]);
});

test("slotLabelContent receives time null at the exclusive 24:00 end, never 23:00 or 00:00", async ({
  page,
}) => {
  await openDemo(page, "basic");
  const seen = await page.evaluate(async () => {
    const calendar = document.createElement("calendar-view");
    calendar.setAttribute("view", "day");
    calendar.setAttribute("date", "2026-09-03");
    calendar.setAttribute("slot-min", "00:00");
    calendar.setAttribute("slot-max", "24:00");
    /** @type {any} */ (calendar).events = [];
    /** @type {Array<{ time: string | null, minutes: number }>} */
    const infos = [];
    /** @type {any} */ (calendar).configure({
      slotLabelContent: (/** @type {any} */ info) => {
        infos.push({ time: info.time?.toString() ?? null, minutes: info.minutes });
        return null;
      },
    });
    document.body.append(calendar);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    calendar.remove();
    return infos;
  });
  const byMinutes = new Map(seen.map((info) => [info.minutes, info.time]));
  expect(byMinutes.get(0)).toBe("00:00:00");
  expect(byMinutes.get(1380)).toBe("23:00:00");
  expect(byMinutes.get(1440)).toBeNull();
});
