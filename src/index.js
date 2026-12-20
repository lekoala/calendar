import { CalendarViewElement, dates } from "./calendar-view.js";
import { DEFAULT_LABELS, formatLabel, resolveLabels } from "./core/labels.js";
import { queryOverlaps, rangesOverlap } from "./core/overlaps.js";

/**
 * Public type surface for package consumers. These typedefs carry no
 * runtime: they exist so the generated declarations let an application name
 * the configuration and hook info types from the package root instead of
 * reaching into a subpath the exports map does not expose.
 *
 * @typedef {import("./calendar-view.js").CalendarConfig} CalendarConfig
 * @typedef {import("./calendar-view.js").CalendarScrollMode} CalendarScrollMode
 * @typedef {import("./calendar-view.js").CalendarData} CalendarData
 * @typedef {import("./calendar-view.js").SourceQuery} SourceQuery
 * @typedef {import("./calendar-view.js").ExternalDropMeta} ExternalDropMeta
 * @typedef {import("./calendar-view.js").InteractionPolicyInput} InteractionPolicyInput
 * @typedef {import("./calendar-view.js").InteractionPolicyTarget} InteractionPolicyTarget
 * @typedef {import("./render/dom.js").CalendarView} CalendarView
 * @typedef {import("./render/dom.js").EventSurface} EventSurface
 * @typedef {import("./render/dom.js").ContentResult} ContentResult
 * @typedef {import("./render/dom.js").EventContentInfo} EventContentInfo
 * @typedef {import("./render/dom.js").DayHeaderContentInfo} DayHeaderContentInfo
 * @typedef {import("./render/dom.js").ResourceHeaderContentInfo} ResourceHeaderContentInfo
 * @typedef {import("./render/dom.js").ResourceGroupContentInfo} ResourceGroupContentInfo
 * @typedef {import("./render/dom.js").CornerContentInfo} CornerContentInfo
 * @typedef {import("./render/dom.js").SlotLabelContentInfo} SlotLabelContentInfo
 * @typedef {import("./render/dom.js").MoreLinkContentInfo} MoreLinkContentInfo
 * @typedef {import("./render/dom.js").BackgroundContentInfo} BackgroundContentInfo
 */

export {
  CalendarViewElement,
  DEFAULT_LABELS,
  dates,
  formatLabel,
  queryOverlaps,
  rangesOverlap,
  resolveLabels,
};
export function defineCalendarView(name = "calendar-view") {
  if (!customElements.get(name)) {
    customElements.define(name, CalendarViewElement);
  }
}
