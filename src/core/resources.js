import { eventOverlapsDate } from "./slicing.js";

/**
 * Resource/date column derivation for the time grid.
 *
 * The core never infers the view from `resources.length`. The renderer
 * chooses explicitly:
 *
 * ```js
 * isResourceView(view)
 *   ? getResourceColumns(resources, dates)
 *   : getTimeGridColumns(dates)
 * ```
 *
 * Consequences:
 * - `timeGrid` with several resources in state still renders one column
 *   per date (`resource: null`);
 * - `resourceTimeGrid` with zero resources renders zero columns (explicit
 *   empty state, never a silent solo fallback).
 *
 * Event/background applicability is intentionally asymmetric:
 * - an event belongs to exactly one resource column; an event without
 *   `resourceId` is visible in solo views and hidden in resource views.
 *   Duplicating it across every resource would suggest N events while the
 *   model holds one;
 * - a background without `resourceId` is global context and applies to
 *   every column. Do not "unify" the two predicates in a refactor.
 */

/**
 * @typedef {object} TimeGridColumn
 * @property {import("temporal-polyfill").Temporal.PlainDate} date
 * @property {import("./model.js").NormalizedResource | null} resource
 */

/**
 * Solo columns: one per date, no resource dimension.
 *
 * @param {Array<import("temporal-polyfill").Temporal.PlainDate>} dates
 * @returns {TimeGridColumn[]}
 */
export function getTimeGridColumns(dates) {
  return dates.map((date) => ({ date, resource: null }));
}

/**
 * Resource columns in `resource -> dates` order: all dates of resource A,
 * then all dates of resource B, and so on. An empty resource list yields
 * an empty column list.
 *
 * @param {Array<import("./model.js").NormalizedResource>} resources
 * @param {Array<import("temporal-polyfill").Temporal.PlainDate>} dates
 * @returns {TimeGridColumn[]}
 */
export function getResourceColumns(resources, dates) {
  return resources.flatMap((resource) => dates.map((date) => ({ date, resource })));
}

/**
 * One-level resource grouping: labels and order only.
 *
 * Declared group order defines the section order, the `resources` array
 * defines the order within a section, and the first declaration of an id
 * wins — later duplicates are ignored. Resources without a `groupId`, or
 * whose group id was not declared, collect in a trailing `group: null`
 * section so nothing is ever hidden or duplicated. A declared group with no
 * members produces no section.
 *
 * Principles: a declared group id that is never used only claims nothing,
 * and an unknown `resource.groupId` only makes that resource trailing. The
 * helper reads nothing else — no nesting, no children, no collapse.
 *
 * @param {Array<import("./model.js").NormalizedResource>} resources
 * @param {Array<import("./model.js").NormalizedResourceGroup>} [resourceGroups]
 * @returns {Array<{ group: import("./model.js").NormalizedResourceGroup | null, resources: Array<import("./model.js").NormalizedResource> }>}
 */
export function groupResources(resources, resourceGroups = []) {
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Array<{ group: import("./model.js").NormalizedResourceGroup | null, resources: Array<import("./model.js").NormalizedResource> }>} */
  const sections = [];
  for (const group of resourceGroups) {
    const id = String(group.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const members = resources.filter(
      (resource) => resource.groupId != null && String(resource.groupId) === id,
    );
    if (members.length > 0) sections.push({ group, resources: members });
  }
  const leftover = resources.filter(
    (resource) => resource.groupId == null || !seen.has(String(resource.groupId)),
  );
  if (leftover.length > 0) sections.push({ group: null, resources: leftover });
  return sections;
}

/**
 * An event belongs to a column when the resource matches. Solo columns
 * (`resource: null`) accept every event; resource columns require an exact
 * `resourceId` match, so unassigned events stay hidden in resource grids.
 *
 * @param {{ resourceId?: string | null }} event
 * @param {TimeGridColumn} column
 * @returns {boolean}
 */
export function eventBelongsToColumn(event, column) {
  if (!column.resource) return true;
  return event.resourceId === column.resource.id;
}

/**
 * A background applies to a column when it is global (`resourceId` absent)
 * or targeted at that column's resource. Solo columns accept everything.
 *
 * @param {{ resourceId?: string | null }} background
 * @param {TimeGridColumn} column
 * @returns {boolean}
 */
export function backgroundAppliesToColumn(background, column) {
  if (!column.resource) return true;
  if (background.resourceId == null) return true;
  return background.resourceId === column.resource.id;
}

/**
 * Contiguous civil range spans, split at resource boundaries and unmatched
 * columns. The caller supplies event or background applicability explicitly.
 *
 * @param {TimeGridColumn[]} columns
 * @param {{ start: unknown, end: unknown, resourceId?: string | null }} range
 * @param {typeof eventBelongsToColumn} applies
 * @param {string} timeZone
 * @returns {Array<{ startDay: number, endDay: number }>}
 */
export function getDaySpans(columns, range, applies, timeZone) {
  /** @type {Array<{ startDay: number, endDay: number }>} */
  const spans = [];
  for (let index = 0; index < columns.length; index += 1) {
    const column = columns[index];
    if (!applies(range, column) || !eventOverlapsDate(range, column.date, timeZone)) continue;
    const previous = spans[spans.length - 1];
    if (previous?.endDay === index && columns[index - 1].resource === column.resource) {
      previous.endDay = index + 1;
    } else {
      spans.push({ startDay: index, endDay: index + 1 });
    }
  }
  return spans;
}
