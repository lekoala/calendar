import { eventGeometry } from "./geometry.js";
import { layoutEvents } from "./layout.js";
import { civilDateKey, projectRange, sliceProjectedRangeForDay } from "./slicing.js";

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
  /** @type {Set<string>} */
  const renderedResourceIds = new Set();
  let hasSoloColumns = false;
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index];
    const dateKey = civilDateKey(column.date);
    const dateIndexes = columnsByDate.get(dateKey) ?? [];
    dateIndexes.push(index);
    columnsByDate.set(dateKey, dateIndexes);
    if (!column.resource) {
      hasSoloColumns = true;
      const soloIndexes = soloColumnsByDate.get(dateKey) ?? [];
      soloIndexes.push(index);
      soloColumnsByDate.set(dateKey, soloIndexes);
    } else {
      renderedResourceIds.add(column.resource.id);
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
    if (!hasSoloColumns) {
      if (isBackground) {
        if (range.resourceId != null && !renderedResourceIds.has(range.resourceId)) return;
      } else if (range.resourceId == null || !renderedResourceIds.has(range.resourceId)) {
        return;
      }
    }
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
