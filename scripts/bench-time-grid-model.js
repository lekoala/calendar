import { performance } from "node:perf_hooks";
import { Temporal } from "temporal-polyfill";
import { normalizeBackground, normalizeEvent, normalizeResource } from "../src/core/model.js";
import { getResourceColumns } from "../src/core/resources.js";
import { deriveTimedColumns } from "../src/core/time-grid-model.js";

const timeZone = "Europe/Brussels";
const slotMin = 420;
const slotMax = 1140;
const options = { timeZone, slotMin, slotMax, pxPerMinute: 1 };
const dates = [0, 1, 2].map((offset) => Temporal.PlainDate.from("2026-09-07").add({ days: offset }));
const resources = Array.from({ length: 20 }, (_, index) => normalizeResource({ id: `resource-${index}` }));
const columns = getResourceColumns(resources, dates);

/** @param {number} totalSeconds */
function clock(totalSeconds) {
  const hour = Math.floor(totalSeconds / 3600);
  const minute = Math.floor((totalSeconds % 3600) / 60);
  const second = totalSeconds % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
}

/**
 * Dense but mostly non-overlapping resource events. Events are
 * round-robined across the 20 resource × 3 day columns, matching the shape
 * of a loaded visible range rather than a pathological single column.
 *
 * @param {number} count
 */
function makeEvents(count) {
  const columnCount = columns.length;
  const perColumn = Math.ceil(count / columnCount);
  const spacingSeconds = Math.max(60, Math.floor(((slotMax - slotMin) * 60) / perColumn));
  const durationSeconds = Math.max(30, Math.floor(spacingSeconds * 0.65));
  const events = [];
  for (let index = 0; index < count; index += 1) {
    const columnIndex = index % columnCount;
    const slot = Math.floor(index / columnCount);
    const resourceIndex = Math.floor(columnIndex / dates.length);
    const dateIndex = columnIndex % dates.length;
    const startSeconds = slotMin * 60 + slot * spacingSeconds;
    const endSeconds = startSeconds + durationSeconds;
    if (endSeconds > slotMax * 60) continue;
    const date = dates[dateIndex].toString();
    events.push(
      normalizeEvent({
        id: `event-${index}`,
        resourceId: `resource-${resourceIndex}`,
        start: `${date}T${clock(startSeconds)}+02:00[Europe/Brussels]`,
        end: `${date}T${clock(endSeconds)}+02:00[Europe/Brussels]`,
      }),
    );
  }
  return events;
}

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
for (let index = 0; index < resources.length; index += 1) {
  const date = dates[index % dates.length].toString();
  backgrounds.push(
    normalizeBackground({
      id: `resource-background-${index}`,
      resourceId: `resource-${index}`,
      start: `${date}T08:00:00+02:00[Europe/Brussels]`,
      end: `${date}T18:00:00+02:00[Europe/Brussels]`,
    }),
  );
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

console.log("time-grid model derivation, 20 resources × 3 days (60 columns), 23 backgrounds");
console.log("events | median | min | segments");
for (const count of [300, 1500, 5000]) {
  const events = makeEvents(count);
  const batched = measure(() => deriveTimedColumns(columns, events, backgrounds, options));
  const models = deriveTimedColumns(columns, events, backgrounds, options);
  const segments = models.reduce((sum, model) => sum + model.events.length, 0);
  console.log(`${count} | ${batched.median.toFixed(2)}ms | ${batched.min.toFixed(2)}ms | ${segments}`);
}
