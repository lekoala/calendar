import { Temporal } from "temporal-polyfill";
import { eventGeometry } from "./geometry.js";
import { layoutEvents } from "./layout.js";
import { toZonedDateTime, wallTimeMinutes } from "./slicing.js";

/**
 * @typedef {object} ProjectedRange
 * @property {Temporal.ZonedDateTime} startZoned
 * @property {Temporal.ZonedDateTime} endZoned
 * @property {number} startKey
 * @property {number} endKey
 * @property {number} startWall
 * @property {number} endWall
 */

/**
 * Dense numeric key for ordering and indexing ISO civil dates without paying
 * for a string projection in every render.
 *
 * @param {Temporal.PlainDate | Temporal.PlainDateTime} date
 * @returns {number}
 */
function plainDateKey(date) {
  const isoDate = date.calendarId === "iso8601" ? date : date.withCalendar("iso8601");
  return isoDate.year * 10_000 + isoDate.month * 100 + isoDate.day;
}

/**
 * First index whose key is `target` or greater.
 *
 * @param {number[]} keys sorted civil-date keys
 * @param {number} target
 * @returns {number}
 */
function lowerBound(keys, target) {
  let low = 0;
  let high = keys.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (keys[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * First index whose key is greater than `target`.
 *
 * @param {number[]} keys sorted civil-date keys
 * @param {number} target
 * @returns {number}
 */
function upperBound(keys, target) {
  let low = 0;
  let high = keys.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (keys[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Project one timed range into the render zone once. Slicing individual
 * columns then only compares numeric date keys and wall-minute projections.
 *
 * @param {{ start: unknown, end: unknown }} range
 * @param {string} timeZone
 * @returns {ProjectedRange | null}
 */
function projectRange(range, timeZone) {
  const startZoned = toZonedDateTime(range.start, timeZone);
  const endZoned = toZonedDateTime(range.end, timeZone);
  if (Temporal.ZonedDateTime.compare(endZoned, startZoned) <= 0) return null;
  const startPlain = startZoned.toPlainDateTime();
  const endPlain = endZoned.toPlainDateTime();
  return {
    startZoned,
    endZoned,
    startKey: plainDateKey(startPlain),
    endKey: plainDateKey(endPlain),
    startWall: wallTimeMinutes(startPlain),
    endWall: wallTimeMinutes(endPlain),
  };
}

/**
 * Slice an already projected range with the same wall-clock/DST contract as
 * `sliceRangeForDay()`.
 *
 * @param {ProjectedRange} range
 * @param {number} dateKey
 * @param {{ slotMin: number, slotMax: number }} options
 * @returns {{ start: number, end: number } | null}
 */
function sliceProjectedRangeForDay(range, dateKey, options) {
  const startWall = dateKey === range.startKey ? range.startWall : options.slotMin;
  let endWall = dateKey === range.endKey ? range.endWall : options.slotMax;
  // During a backward clock change, valid instants can project to reversed
  // or equal wall times. Keep the start anchor and display elapsed duration
  // for this otherwise invisible slice; canonical boundaries stay unchanged.
  if (endWall <= startWall && dateKey === range.startKey && dateKey === range.endKey) {
    endWall = startWall + range.startZoned.until(range.endZoned).total({ unit: "minutes" });
  }
  const clippedStart = Math.max(options.slotMin, startWall);
  const clippedEnd = Math.min(options.slotMax, endWall);
  if (clippedEnd <= clippedStart) return null;
  return { start: clippedStart, end: clippedEnd };
}

/**
 * @param {Array<{ events: Array<{ event: import("./model.js").NormalizedEvent, start: number, end: number }>, backgrounds: Array<{ background: import("./model.js").NormalizedBackground, start: number, end: number }> }>} columnData
 * @param {{ timeZone: string, slotMin: number, slotMax: number, pxPerMinute: number }} options
 */
function finishTimedColumns(columnData, options) {
  return columnData.map(({ events, backgrounds }) => ({
    events: layoutEvents(events).map((item) => ({
      ...item,
      geometry: eventGeometry({
        startMinutes: item.start,
        endMinutes: item.end,
        dayStartMinutes: options.slotMin,
        pxPerMinute: options.pxPerMinute,
      }),
    })),
    backgrounds: backgrounds.map((item) => ({
      ...item,
      geometry: eventGeometry({
        startMinutes: item.start,
        endMinutes: item.end,
        dayStartMinutes: options.slotMin,
        pxPerMinute: options.pxPerMinute,
        gap: 0,
      }),
    })),
  }));
}

/**
 * Clip timed ranges to every column in one pass over events and backgrounds.
 *
 * The renderer used to ask every column to scan the complete collections.
 * This derivation instead indexes the rendered dates/resources once, projects
 * each Temporal boundary once, then writes each overlapping slice directly
 * into its target columns. Input order inside every column is unchanged,
 * which keeps layout ties deterministic.
 *
 * @param {import("./resources.js").TimeGridColumn[]} columns
 * @param {import("./model.js").NormalizedEvent[]} events
 * @param {import("./model.js").NormalizedBackground[]} backgrounds
 * @param {{ timeZone: string, slotMin: number, slotMax: number, pxPerMinute: number }} options
 */
export function deriveTimedColumns(columns, events, backgrounds, options) {
  /** @type {Array<{ events: Array<{ event: import("./model.js").NormalizedEvent, start: number, end: number }>, backgrounds: Array<{ background: import("./model.js").NormalizedBackground, start: number, end: number }> }>} */
  const columnData = columns.map(() => ({ events: [], backgrounds: [] }));
  if (columns.length === 0) return [];

  /** @type {Map<number, number[]>} */
  const columnsByDate = new Map();
  /** @type {Map<number, number[]>} */
  const soloColumnsByDate = new Map();
  /** @type {Map<string, number[]>} */
  const resourceColumnsByKey = new Map();
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index];
    const dateKey = plainDateKey(column.date);
    const dateIndexes = columnsByDate.get(dateKey) ?? [];
    dateIndexes.push(index);
    columnsByDate.set(dateKey, dateIndexes);
    if (!column.resource) {
      const soloIndexes = soloColumnsByDate.get(dateKey) ?? [];
      soloIndexes.push(index);
      soloColumnsByDate.set(dateKey, soloIndexes);
    } else {
      const key = `${column.resource.id}|${dateKey}`;
      const resourceIndexes = resourceColumnsByKey.get(key) ?? [];
      resourceIndexes.push(index);
      resourceColumnsByKey.set(key, resourceIndexes);
    }
  }

  const dateEntries = [...columnsByDate.entries()].sort(([a], [b]) => a - b);
  const dateKeys = dateEntries.map(([key]) => key);

  /**
   * @param {import("./model.js").NormalizedEvent | import("./model.js").NormalizedBackground} range
   * @param {boolean} isBackground
   */
  const distribute = (range, isBackground) => {
    if (range.allDay === true) return;
    const projected = projectRange(range, options.timeZone);
    if (!projected) return;
    const first = lowerBound(dateKeys, projected.startKey);
    const last = upperBound(dateKeys, projected.endKey);
    for (let dateIndex = first; dateIndex < last; dateIndex += 1) {
      const [dateKey, indexes] = dateEntries[dateIndex];
      const soloIndexes = soloColumnsByDate.get(dateKey) ?? [];
      const exactIndexes =
        range.resourceId == null ? [] : (resourceColumnsByKey.get(`${range.resourceId}|${dateKey}`) ?? []);
      const globalBackground = isBackground && range.resourceId == null;
      if (!globalBackground && soloIndexes.length === 0 && exactIndexes.length === 0) continue;

      const slice = sliceProjectedRangeForDay(projected, dateKey, options);
      if (!slice) continue;
      /** @param {number} columnIndex */
      const write = (columnIndex) => {
        if (isBackground) {
          columnData[columnIndex].backgrounds.push({
            background: /** @type {import("./model.js").NormalizedBackground} */ (range),
            ...slice,
          });
        } else {
          columnData[columnIndex].events.push({
            event: /** @type {import("./model.js").NormalizedEvent} */ (range),
            ...slice,
          });
        }
      };
      if (globalBackground) {
        for (const columnIndex of indexes) write(columnIndex);
      } else {
        for (const columnIndex of soloIndexes) write(columnIndex);
        for (const columnIndex of exactIndexes) write(columnIndex);
      }
    }
  };

  for (const event of events) distribute(event, false);
  for (const background of backgrounds) distribute(background, true);

  return finishTimedColumns(columnData, options);
}
