import { performance } from "node:perf_hooks";
import { Temporal } from "temporal-polyfill";
import { normalizeBackground, normalizeEvent, normalizeResource } from "../src/core/model.js";
import { getResourceColumns, getTimeGridColumns } from "../src/core/resources.js";
import { deriveTimedColumns } from "../src/core/time-grid-model.js";

const timeZone = "Europe/Brussels";
const slotMin = 420;
const slotMax = 1140;
const options = { timeZone, slotMin, slotMax, pxPerMinute: 1 };

/** @param {number} count */
function makeDates(count) {
  return Array.from({ length: count }, (_, index) =>
    Temporal.PlainDate.from("2026-09-07").add({ days: index }),
  );
}

/** @param {number} count */
function makeResources(count) {
  return Array.from({ length: count }, (_, index) => normalizeResource({ id: `resource-${index}` }));
}

/** @param {number} totalSeconds */
function clock(totalSeconds) {
  const hour = Math.floor(totalSeconds / 3600);
  const minute = Math.floor((totalSeconds % 3600) / 60);
  const second = totalSeconds % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

/**
 * Dense but mostly non-overlapping events. Events are round-robined across
 * the virtual resource/date lanes, matching the shape of a loaded visible
 * range rather than a pathological single column.
 *
 * @param {number} count
 * @param {Temporal.PlainDate[]} dates
 * @param {string[]} resourceIds empty for a solo lane shape
 */
function makeEvents(count, dates, resourceIds) {
  const laneCount = dates.length * Math.max(1, resourceIds.length);
  const perLane = Math.ceil(count / laneCount);
  const spacingSeconds = Math.max(60, Math.floor(((slotMax - slotMin) * 60) / perLane));
  const durationSeconds = Math.max(30, Math.floor(spacingSeconds * 0.65));
  const events = [];
  for (let index = 0; index < count; index += 1) {
    const laneIndex = index % laneCount;
    const slot = Math.floor(index / laneCount);
    const resourceIndex = resourceIds.length === 0 ? null : Math.floor(laneIndex / dates.length);
    const dateIndex = laneIndex % dates.length;
    const startSeconds = slotMin * 60 + slot * spacingSeconds;
    const endSeconds = startSeconds + durationSeconds;
    if (endSeconds > slotMax * 60) continue;
    const date = dates[dateIndex].toString();
    events.push(
      normalizeEvent({
        id: `event-${index}`,
        ...(resourceIndex == null ? {} : { resourceId: resourceIds[resourceIndex] }),
        start: `${date}T${clock(startSeconds)}+02:00[Europe/Brussels]`,
        end: `${date}T${clock(endSeconds)}+02:00[Europe/Brussels]`,
      }),
    );
  }
  return events;
}

/**
 * @param {Temporal.PlainDate[]} dates
 * @param {string[]} resourceIds
 */
function makeBackgrounds(dates, resourceIds) {
  /** @type {import("../src/core/model.js").NormalizedBackground[]} */
  const backgrounds = [];
  for (const [index, date] of dates.entries()) {
    backgrounds.push(
      normalizeBackground({
        id: `global-${index}`,
        resourceId: null,
        start: `${date}T08:00:00+02:00[Europe/Brussels]`,
        end: `${date}T18:00:00+02:00[Europe/Brussels]`,
      }),
    );
  }
  for (let index = 0; index < resourceIds.length; index += 1) {
    const date = dates[index % dates.length].toString();
    backgrounds.push(
      normalizeBackground({
        id: `resource-background-${index}`,
        resourceId: resourceIds[index],
        start: `${date}T08:00:00+02:00[Europe/Brussels]`,
        end: `${date}T18:00:00+02:00[Europe/Brussels]`,
      }),
    );
  }
  return backgrounds;
}

/**
 * @param {() => unknown} run
 * @returns {{ median: number, min: number }}
 */
function measure(run) {
  for (let index = 0; index < 3; index += 1) run();
  /** @type {number[]} */
  const times = [];
  for (let index = 0; index < 15; index += 1) {
    const started = performance.now();
    run();
    times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  return { median: times[Math.floor(times.length / 2)], min: times[0] };
}

/**
 * @param {object} scenario
 * @param {string} scenario.label
 * @param {import("../src/core/resources.js").TimeGridColumn[]} scenario.columns
 * @param {Temporal.PlainDate[]} scenario.dates
 * @param {string[]} scenario.backgroundResourceIds
 * @param {string[]} scenario.eventResourceIds
 * @param {number[]} scenario.counts
 */
function runScenario({ label, columns, dates, backgroundResourceIds, eventResourceIds, counts }) {
  const backgrounds = makeBackgrounds(dates, backgroundResourceIds);
  console.log(
    `\n${label}, ${columns.length} ${columns.length === 1 ? "column" : "columns"}, ${backgrounds.length} backgrounds`,
  );
  console.log("events | median | min | segments");
  for (const count of counts) {
    const events = makeEvents(count, dates, eventResourceIds);
    const batched = measure(() => deriveTimedColumns(columns, events, backgrounds, options));
    const models = deriveTimedColumns(columns, events, backgrounds, options);
    const segments = models.reduce((sum, model) => sum + model.events.length, 0);
    console.log(`${count} | ${batched.median.toFixed(2)}ms | ${batched.min.toFixed(2)}ms | ${segments}`);
  }
}

/**
 * @param {object} scenario
 * @param {string} scenario.label
 * @param {number} scenario.resourceCount
 * @param {number} scenario.dayCount
 * @param {number[]} scenario.counts
 * @param {number} [scenario.eventResourceCount]
 */
function runResourceScenario({ label, resourceCount, dayCount, counts, eventResourceCount = resourceCount }) {
  const dates = makeDates(dayCount);
  const resources = makeResources(resourceCount);
  const resourceIds = resources.map((resource) => resource.id);
  const eventResourceIds = Array.from({ length: eventResourceCount }, (_, index) => `resource-${index}`);
  runScenario({
    label,
    columns: getResourceColumns(resources, dates),
    dates,
    backgroundResourceIds: resourceIds,
    eventResourceIds,
    counts,
  });
}

console.log("time-grid model derivation");

runResourceScenario({
  label: "1 resource × 1 day",
  resourceCount: 1,
  dayCount: 1,
  counts: [50],
});

{
  const dates = makeDates(7);
  runScenario({
    label: "solo × 7 days",
    columns: getTimeGridColumns(dates),
    dates,
    backgroundResourceIds: [],
    eventResourceIds: [],
    counts: [350],
  });
}

runResourceScenario({
  label: "20 resources × 3 days",
  resourceCount: 20,
  dayCount: 3,
  counts: [300, 1500, 5000],
});

runResourceScenario({
  label: "2 of 100 resources visible × 3 days",
  resourceCount: 2,
  dayCount: 3,
  eventResourceCount: 100,
  counts: [3000],
});
