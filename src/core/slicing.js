import { Temporal } from "temporal-polyfill";
import { formatClock, toPlainDate } from "./dates.js";

/**
 * Temporal day slicing for timed events and backgrounds.
 *
 * Single pipeline, no renderer-side date math:
 *
 * ```text
 * input -> normalize to ZonedDateTime -> withTimeZone(calendar.timeZone)
 *   -> compare PlainDate -> wall-clock minutes -> clip to slot range
 * ```
 *
 * The grid height represents local wall-clock time, not elapsed seconds.
 * On a 23-hour (spring forward) or 25-hour (fall back) day the same wall
 * minutes map to the same vertical position; absolute durations are never
 * used for geometry except for a non-increasing projection across the repeated
 * hour: that slice extends from its start by its positive elapsed duration.
 *
 * @typedef {object} SliceOptions
 * @property {string} timeZone IANA zone used for wall-clock projection
 * @property {number} slotMin visible start in wall minutes from midnight
 * @property {number} slotMax visible end in wall minutes from midnight
 */

/**
 * Normalize a boundary value to a `Temporal.ZonedDateTime` in `timeZone`.
 * Accepts `ZonedDateTime` instances and ISO strings with offset/zone.
 *
 * @param {unknown} value
 * @param {string} timeZone
 * @returns {Temporal.ZonedDateTime}
 */
export function toZonedDateTime(value, timeZone) {
  if (value instanceof Temporal.ZonedDateTime) {
    return value.timeZoneId === timeZone ? value : value.withTimeZone(timeZone);
  }
  if (typeof value === "string") {
    return Temporal.ZonedDateTime.from(value).withTimeZone(timeZone);
  }
  throw new TypeError("Event boundaries must be Temporal.ZonedDateTime or ISO strings");
}

/**
 * Project a half-open range onto absolute instants. Timed boundaries pass
 * through unchanged; all-day civil dates map to their local midnights in
 * `timeZone`. Two consecutive civil midnights therefore span the real 23- or
 * 25-hour DST day without the range ever leaving the civil calendar.
 *
 * @param {unknown} start
 * @param {unknown} end
 * @param {string} timeZone
 * @returns {{ start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime }}
 */
export function instantRangeOf(start, end, timeZone) {
  /** @param {unknown} value @returns {Temporal.ZonedDateTime} */
  const project = (value) => {
    if (value instanceof Temporal.PlainDate) {
      return value.toZonedDateTime({ timeZone, plainTime: "00:00" });
    }
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return Temporal.PlainDate.from(value).toZonedDateTime({ timeZone, plainTime: "00:00" });
    }
    return toZonedDateTime(value, timeZone);
  };
  return { start: project(start), end: project(end) };
}

/**
 * Wall-clock minutes from midnight for a plain time or date-time.
 *
 * @param {Temporal.PlainTime | Temporal.PlainDateTime} time
 * @returns {number}
 */
export function wallTimeMinutes(time) {
  return time.hour * 60 + time.minute + time.second / 60 + time.millisecond / 60000;
}

/**
 * Wall-clock minutes from midnight for a zoned value.
 *
 * @param {Temporal.ZonedDateTime} zoned
 * @returns {number}
 */
export function wallMinutes(zoned) {
  return wallTimeMinutes(zoned.toPlainTime());
}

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
export function civilDateKey(date) {
  const isoDate = date.calendarId === "iso8601" ? date : date.withCalendar("iso8601");
  return isoDate.year * 10_000 + isoDate.month * 100 + isoDate.day;
}

/**
 * Project one timed range into the render zone once. Slicing individual
 * columns then only compares numeric date keys and wall-minute projections.
 *
 * @param {{ start: unknown, end: unknown }} range
 * @param {string} timeZone
 * @returns {ProjectedRange | null}
 */
export function projectRange(range, timeZone) {
  const startZoned = toZonedDateTime(range.start, timeZone);
  const endZoned = toZonedDateTime(range.end, timeZone);
  if (Temporal.ZonedDateTime.compare(endZoned, startZoned) <= 0) return null;
  const startPlain = startZoned.toPlainDateTime();
  const endPlain = endZoned.toPlainDateTime();
  return {
    startZoned,
    endZoned,
    startKey: civilDateKey(startPlain),
    endKey: civilDateKey(endPlain),
    startWall: wallTimeMinutes(startPlain),
    endWall: wallTimeMinutes(endPlain),
  };
}

/**
 * Slice an already projected range onto one civil date key, clipped to the
 * visible slot range. Returns `null` when the visible slice has no positive
 * duration.
 *
 * @param {ProjectedRange} range
 * @param {number} dateKey
 * @param {{ slotMin: number, slotMax: number }} options
 * @returns {{ start: number, end: number } | null}
 */
export function sliceProjectedRangeForDay(range, dateKey, options) {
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
 * Slice a [start, end) range onto one civil date, clipped to the visible
 * slot range. Returns `null` when the visible slice has no positive
 * duration.
 *
 * Multi-day input is clipped per day, so `Mon 22:00 -> Tue 02:00` yields
 * `Mon 22:00 -> slotMax` on Monday and `slotMin -> 02:00` on Tuesday.
 *
 * @param {object} input
 * @param {unknown} input.start range start (ZonedDateTime or ISO string)
 * @param {unknown} input.end range end (ZonedDateTime or ISO string)
 * @param {Temporal.PlainDate | string} input.date civil date to slice for
 * @param {string} input.timeZone
 * @param {number} input.slotMin
 * @param {number} input.slotMax
 * @returns {{ start: number, end: number } | null}
 */
export function sliceRangeForDay({ start, end, date, timeZone, slotMin, slotMax }) {
  const projected = projectRange({ start, end }, timeZone);
  if (!projected) return null;
  const dateKey = civilDateKey(toPlainDate(date));
  if (dateKey < projected.startKey || dateKey > projected.endKey) return null;
  return sliceProjectedRangeForDay(projected, dateKey, { slotMin, slotMax });
}

/**
 * Slice a timed event or background onto one civil date.
 *
 * @param {{ start: unknown, end: unknown }} event
 * @param {Temporal.PlainDate | string} date
 * @param {SliceOptions} options
 * @returns {{ start: number, end: number } | null}
 */
export function sliceTimedEventForDay(event, date, options) {
  return sliceRangeForDay({
    start: event.start,
    end: event.end,
    date,
    timeZone: options.timeZone,
    slotMin: options.slotMin,
    slotMax: options.slotMax,
  });
}

/**
 * Human-readable event summary for accessible names and live announcements.
 * Wall-clock based, locale-independent: `Title, 2026-09-03, 09:00 to 10:30`.
 * The end date is repeated only when it differs from the start date.
 *
 * All-day events name their civil span instead: `Title, 2026-09-03, all day`
 * for a single day and `Title, 2026-09-03 to 2026-09-05, all day` for the
 * inclusive `[start, end)` coverage.
 *
 * @param {{ title?: unknown, start: unknown, end: unknown }} event
 * @param {string} timeZone
 * @param {string} [untitled] fallback title, defaults to the English label
 * @returns {string}
 */
export function describeEvent(event, timeZone, untitled = "Event") {
  const title = event.title ?? untitled;
  if (event.start instanceof Temporal.PlainDate) {
    const endPlain = /** @type {Temporal.PlainDate} */ (event.end);
    const span = endPlain.since(event.start).days;
    if (span <= 1) return `${title}, ${event.start.toString()}, all day`;
    return `${title}, ${event.start.toString()} to ${endPlain.subtract({ days: 1 }).toString()}, all day`;
  }
  const start = toZonedDateTime(event.start, timeZone);
  const end = toZonedDateTime(event.end, timeZone);
  const startDay = start.toPlainDate().toString();
  const endDay = end.toPlainDate().toString();
  const startText = `${startDay}, ${formatClock(wallMinutes(start))}`;
  const endText =
    startDay === endDay ? formatClock(wallMinutes(end)) : `${endDay}, ${formatClock(wallMinutes(end))}`;
  return `${title}, ${startText} to ${endText}`;
}

/**
 * Civil-day overlap for summary representations (month cells, list groups).
 * True when any part of [start, end) falls on `date` in `timeZone`. An event
 * ending at the first instant of a civil day does not overlap that day,
 * including when a clock change skips midnight.
 *
 * All-day ranges compare at the civil level over the same half-open span, so
 * a day ending `[D, D+1)` covers exactly one date.
 *
 * @param {{ start: unknown, end: unknown }} range
 * @param {Temporal.PlainDate | string} date
 * @param {string} timeZone
 * @returns {boolean}
 */
export function eventOverlapsDate(range, date, timeZone) {
  const day = toPlainDate(date);
  if (range.start instanceof Temporal.PlainDate) {
    const startDay = /** @type {Temporal.PlainDate} */ (range.start);
    const endDay = /** @type {Temporal.PlainDate} */ (range.end);
    if (Temporal.PlainDate.compare(day, startDay) < 0) return false;
    if (Temporal.PlainDate.compare(day, endDay) >= 0) return false;
    return true;
  }
  const startZoned = toZonedDateTime(range.start, timeZone);
  const endZoned = toZonedDateTime(range.end, timeZone);
  if (Temporal.ZonedDateTime.compare(endZoned, startZoned) <= 0) return false;
  const dayStart = day.toZonedDateTime(timeZone);
  const dayEnd = day.add({ days: 1 }).toZonedDateTime(timeZone);
  return (
    Temporal.ZonedDateTime.compare(dayEnd, dayStart) > 0 &&
    Temporal.ZonedDateTime.compare(startZoned, dayEnd) < 0 &&
    Temporal.ZonedDateTime.compare(endZoned, dayStart) > 0
  );
}
