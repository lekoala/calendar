import { Temporal } from "temporal-polyfill";

/**
 * @typedef {object} CalendarEvent
 * @property {string} id
 * @property {string} [title]
 * @property {unknown} start
 * @property {unknown} end
 * @property {string | null} [resourceId]
 * @property {boolean} [allDay] when true, boundaries are civil `Temporal.PlainDate` (half-open `[start, end)`)
 * @property {boolean} [editable]
 * @property {boolean} [movable]
 * @property {boolean} [resizable]
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * @typedef {Required<Pick<CalendarEvent, "id" | "allDay" | "classNames" | "extendedProps">> & CalendarEvent} NormalizedEvent
 */

/**
 * Unvalidated input: sources and application code may pass partial or
 * mistyped payloads, which normalization either completes or rejects.
 *
 * @typedef {object} EventInput
 * @property {unknown} [id]
 * @property {string} [title]
 * @property {unknown} [start]
 * @property {unknown} [end]
 * @property {string | number | null} [resourceId]
 * @property {boolean} [allDay]
 * @property {boolean} [editable]
 * @property {boolean} [movable]
 * @property {boolean} [resizable]
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * @typedef {object} CalendarResource
 * @property {string} id
 * @property {string} [title]
 * @property {boolean} [selectable]
 * @property {boolean} [droppable]
 * @property {string} [groupId] id of the single-level visual group this resource belongs to
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * @typedef {object} CalendarBackground
 * @property {string} id
 * @property {unknown} start
 * @property {unknown} end
 * @property {string} [resourceId]
 * @property {boolean} [allDay] when true, boundaries are civil `Temporal.PlainDate`
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * Canonical boundary value for one event/background end. Timed ranges use
 * `Temporal.ZonedDateTime` instances; all-day ranges use `Temporal.PlainDate`
 * civil dates. Both keep the same half-open `[start, end)` contract, and the
 * conversion is strict: an `allDay` flag never changes the nature of already
 * dated input, and neither type silently accepts the other.
 *
 * @param {unknown} value
 * @param {boolean} allDay
 * @returns {Temporal.ZonedDateTime | Temporal.PlainDate}
 */
export function normalizeRangeBound(value, allDay) {
  if (allDay) {
    if (value instanceof Temporal.PlainDate) return value;
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return Temporal.PlainDate.from(value);
    }
    throw new TypeError("All-day boundaries must be Temporal.PlainDate or YYYY-MM-DD strings");
  }
  if (value instanceof Temporal.ZonedDateTime) return value;
  if (typeof value === "string") {
    try {
      return Temporal.ZonedDateTime.from(value);
    } catch {
      // Date-only strings never parse as instants; fall through to the
      // strict error so mis-flagged all-day input fails loudly.
    }
  }
  throw new TypeError("Timed boundaries must be Temporal.ZonedDateTime or ISO strings with a zone");
}

/**
 * Canonical `resourceId`: `null` when unset, otherwise a string. Resource ids
 * and event resource references are stringified here so a numeric SQL id does
 * not silently detach its event from the matching resource column.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeResourceId(value) {
  return value == null ? null : String(value);
}

/**
 * True when a canonical `[start, end)` range is inverted (`end < start`).
 * Timed and civil bounds are compared with their own `Temporal` relation;
 * equal-length and mixed-type pairs are never inverted (mixed types are
 * already rejected by `normalizeRangeBound`).
 *
 * @param {unknown} start
 * @param {unknown} end
 * @returns {boolean}
 */
export function isInvertedRange(start, end) {
  if (start instanceof Temporal.ZonedDateTime && end instanceof Temporal.ZonedDateTime) {
    return Temporal.ZonedDateTime.compare(end, start) < 0;
  }
  if (start instanceof Temporal.PlainDate && end instanceof Temporal.PlainDate) {
    return Temporal.PlainDate.compare(end, start) < 0;
  }
  return false;
}

/**
 * True when a civil half-open range covers no day. All-day events and
 * backgrounds must span at least one civil day; timed events keep their
 * separate contract, where a zero-length range remains meaningful.
 *
 * @param {unknown} start
 * @param {unknown} end
 * @returns {boolean}
 */
export function isInvalidCivilRange(start, end) {
  return (
    start instanceof Temporal.PlainDate &&
    end instanceof Temporal.PlainDate &&
    Temporal.PlainDate.compare(end, start) <= 0
  );
}

/**
 * Canonical id: normalized through `String(...)` everywhere, and required
 * to be non-empty after that coercion. `""` is rejected for the same reason
 * `reveal()` treats it as invalid: an empty key cannot address one item.
 *
 * @param {unknown} value
 * @param {string} kind
 * @returns {string}
 */
function normalizeId(value, kind) {
  if (value == null || String(value) === "") {
    throw new TypeError(`${kind} requires a non-empty id`);
  }
  return String(value);
}

/**
 * `classNames` must be an array of strings when provided. Silently
 * iterating a string would turn `"cv-x"` into `['c', 'v', '-', 'x']`, and
 * coercing elements would disguise the same class of caller bug.
 *
 * @param {unknown} value
 * @param {string} kind
 * @returns {string[]}
 */
function normalizeClassNames(value, kind) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new TypeError(`${kind} classNames must be an array of strings`);
  }
  for (const name of value) {
    if (typeof name !== "string") {
      throw new TypeError(`${kind} classNames must be an array of strings`);
    }
  }
  return [...value];
}

/**
 * True for values created by an object literal, `new Object()` or
 * `Object.create(null)` — the shapes whose own enumerable keys a spread
 * actually preserves. A `Map`/`Set`/class instance would spread to almost
 * nothing and silently lose its content, so it is not a plain object here.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * `extendedProps` is opaque application metadata held in one plain object.
 * Anything else (a string spread into indexed keys, an array, a `Map`
 * losing its entries) is a caller bug that should fail loudly instead of
 * being reinterpreted.
 *
 * @param {unknown} value
 * @param {string} kind
 * @returns {Record<string, unknown>}
 */
function normalizeExtendedProps(value, kind) {
  if (value == null) return {};
  if (!isPlainObject(value)) {
    throw new TypeError(`${kind} extendedProps must be a plain object`);
  }
  return { ...value };
}

/**
 * @param {unknown} item
 * @param {string} kind
 */
function assertItemObject(item, kind) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new TypeError(`${kind} must be an object`);
  }
}

/**
 * Normalize a whole collection atomically: the payload must be an array,
 * every item must normalize, and ids must be unique after normalization
 * (`42` and `"42"` collide). Throwing here leaves the caller's previous
 * state untouched, which is what makes a malformed source payload safe to
 * reject without clearing valid data.
 *
 * Resource groups are the one collection that opts into `firstWins`:
 * grouping is ordering and labels only, and `groupResources` has always
 * defined duplicate group ids as first-wins — rejecting them here would
 * break that contract for no integrity gain.
 *
 * @template {{ id: string }} T
 * @param {unknown} items
 * @param {(item: never) => T} normalize
 * @param {string} kind
 * @param {{ firstWins?: boolean }} [options]
 * @returns {T[]}
 */
export function normalizeCollection(items, normalize, kind, options = {}) {
  if (!Array.isArray(items)) {
    throw new TypeError(`${kind} collection must be an array`);
  }
  /** @type {T[]} */
  const normalized = [];
  const seen = new Set();
  for (const item of items) {
    const entry = normalize(/** @type {never} */ (item));
    if (seen.has(entry.id)) {
      if (options.firstWins) continue;
      throw new TypeError(`Duplicate ${kind} id "${entry.id}"`);
    }
    seen.add(entry.id);
    normalized.push(entry);
  }
  return normalized;
}

/**
 * @param {EventInput | BackgroundInput} item
 * @param {"Event" | "Background"} kind
 */
function normalizeRangeItem(item, kind) {
  assertItemObject(item, kind);
  if (item.id == null || item.start == null || item.end == null) {
    throw new TypeError(`${kind} requires id, start and end`);
  }
  const { classNames, extendedProps, start, end, allDay = false, resourceId, ...rest } = item;
  const normalizedStart = normalizeRangeBound(start, allDay);
  const normalizedEnd = normalizeRangeBound(end, allDay);
  if (isInvertedRange(normalizedStart, normalizedEnd)) {
    throw new TypeError(`${kind} end must not precede start`);
  }
  if (allDay && isInvalidCivilRange(normalizedStart, normalizedEnd)) {
    throw new TypeError("All-day ranges must cover at least one day (exclusive end)");
  }
  return {
    ...rest,
    id: normalizeId(item.id, kind),
    // An absent reference stays optional; explicit null means unassigned.
    ...(resourceId === undefined ? {} : { resourceId: normalizeResourceId(resourceId) }),
    allDay,
    start: normalizedStart,
    end: normalizedEnd,
    classNames: normalizeClassNames(classNames, kind),
    extendedProps: normalizeExtendedProps(extendedProps, kind),
  };
}

/**
 * An omitted `editable` stays undecided so the calendar default still applies.
 *
 * @param {EventInput} event
 * @returns {NormalizedEvent}
 */
export function normalizeEvent(event) {
  return normalizeRangeItem(event, "Event");
}

/**
 * Equality of one range boundary. Timed and civil bounds never compare equal
 * across types, mirroring the strictness of `normalizeRangeBound`.
 *
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function sameBound(a, b) {
  if (a === b) return true;
  if (a instanceof Temporal.ZonedDateTime && b instanceof Temporal.ZonedDateTime) return a.equals(b);
  if (a instanceof Temporal.PlainDate && b instanceof Temporal.PlainDate) return a.equals(b);
  return false;
}

/**
 * Structural equality over the three fields a move/resize commit owns.
 * Callers use it to check that a placement they applied is still the one in
 * state before undoing it.
 *
 * @param {{ start?: unknown, end?: unknown, resourceId?: string | null }} a
 * @param {{ start?: unknown, end?: unknown, resourceId?: string | null }} b
 * @returns {boolean}
 */
export function sameRange(a, b) {
  return (
    sameBound(a.start, b.start) &&
    sameBound(a.end, b.end) &&
    (a.resourceId ?? null) === (b.resourceId ?? null)
  );
}

/**
 * @param {Partial<CalendarEvent>} event
 * @param {boolean} [calendarEditable]
 * @returns {boolean}
 */
export function isMovable(event, calendarEditable) {
  return event.movable ?? event.editable ?? calendarEditable ?? true;
}

/**
 * @param {Partial<CalendarEvent>} event
 * @param {boolean} [calendarEditable]
 * @returns {boolean}
 */
export function isResizable(event, calendarEditable) {
  return event.resizable ?? event.editable ?? calendarEditable ?? true;
}

/**
 * @typedef {Required<Pick<CalendarResource, "id" | "title" | "classNames" | "extendedProps">> & CalendarResource} NormalizedResource
 */

/**
 * @typedef {object} ResourceInput
 * @property {unknown} [id]
 * @property {string} [title]
 * @property {boolean} [selectable]
 * @property {boolean} [droppable]
 * @property {string} [groupId]
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * @param {ResourceInput} resource
 * @returns {NormalizedResource}
 */
export function normalizeResource(resource) {
  assertItemObject(resource, "Resource");
  if (resource.id == null) {
    throw new TypeError("Resource requires id");
  }
  const { classNames, extendedProps, groupId, ...rest } = resource;
  return /** @type {NormalizedResource} */ ({
    title: String(resource.id),
    selectable: true,
    droppable: true,
    ...rest,
    ...(groupId == null ? {} : { groupId: String(groupId) }),
    id: normalizeId(resource.id, "Resource"),
    classNames: normalizeClassNames(classNames, "Resource"),
    extendedProps: normalizeExtendedProps(extendedProps, "Resource"),
  });
}

/**
 * One-level visual resource grouping. Grouping is ordering and labels only:
 * the group never filters, selects or constrains its members, and it has no
 * children by design — one level is the whole contract.
 *
 * @typedef {object} CalendarResourceGroup
 * @property {string} id
 * @property {string} [title]
 */

/**
 * @typedef {Required<Pick<CalendarResourceGroup, "id" | "title">> & CalendarResourceGroup} NormalizedResourceGroup
 */

/**
 * @typedef {object} ResourceGroupInput
 * @property {unknown} [id]
 * @property {string} [title]
 */

/**
 * @param {ResourceGroupInput} resourceGroup
 * @returns {NormalizedResourceGroup}
 */
export function normalizeResourceGroup(resourceGroup) {
  assertItemObject(resourceGroup, "Resource group");
  if (resourceGroup.id == null) {
    throw new TypeError("Resource group requires id");
  }
  return /** @type {NormalizedResourceGroup} */ ({
    ...resourceGroup,
    id: normalizeId(resourceGroup.id, "Resource group"),
    title: String(resourceGroup.title ?? resourceGroup.id),
  });
}

/**
 * @typedef {Required<Pick<CalendarBackground, "id" | "allDay" | "classNames" | "extendedProps">> & CalendarBackground} NormalizedBackground
 */

/**
 * @typedef {object} BackgroundInput
 * @property {unknown} [id]
 * @property {unknown} [start]
 * @property {unknown} [end]
 * @property {string | number | null} [resourceId]
 * @property {boolean} [allDay]
 * @property {string[]} [classNames]
 * @property {Record<string, unknown>} [extendedProps]
 */

/**
 * @param {BackgroundInput} background
 * @returns {NormalizedBackground}
 */
export function normalizeBackground(background) {
  return /** @type {NormalizedBackground} */ (normalizeRangeItem(background, "Background"));
}
