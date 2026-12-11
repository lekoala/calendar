import { Temporal } from "temporal-polyfill";
/**
 * Summary month grid. Weeks are full weeks covering the anchor month, from
 * the configured first weekday and without hidden days; leading/trailing
 * days render dimmed. Each cell shows up to `monthEventLimit` chips
 * repeating per overlapped civil day (no spanning bars), then a `+n more`
 * button that reports the day it belongs to rather than proposing a
 * creation. Background ranges are not rendered.
 *
 * Month is solo: events from all resources appear, no resource columns.
 *
 * @param {object} input
 * @param {Temporal.PlainDate[][]} input.weeks
 * @param {number} input.month anchor month number (1-12) for outside detection
 * @param {import("./dom.js").CalendarView} input.view configured calendar view
 * @param {import("../core/model.js").NormalizedEvent[]} input.events
 * @param {object} input.options
 * @param {string} [input.options.timeZone]
 * @param {string} [input.options.locale] BCP 47 tag for the weekday row; hooks stay authoritative
 * @param {import("../core/labels.js").CalendarLabels} [input.options.labels] fixed UI strings, defaulting to English
 * @param {(a: import("../core/model.js").NormalizedEvent, b: import("../core/model.js").NormalizedEvent) => number} [input.options.monthEventOrder]
 * @param {number} [input.options.monthEventLimit]
 * @param {import("./dom.js").EventContent} [input.eventContent]
 * @param {import("./dom.js").MoreLinkContent} [input.moreLinkContent]
 * @param {Temporal.ZonedDateTime} [input.now] render instant, cached by the element; falls back to `Temporal.Now`
 * @param {(range: { start: unknown, end: unknown, resourceId?: string | null }) => import("../core/overlaps.js").RangeContext} [input.getRangeContext] canonical range context for the selected day
 * @param {(input: {
 *   action: "select",
 *   event: import("../core/model.js").NormalizedEvent | null,
 *   start: unknown,
 *   end: unknown,
 *   resourceId: string | null,
 *   allDay?: boolean,
 * }) => import("../core/policy.js").PolicyDecision} [input.checkInteraction] synchronous policy gate for the day selection
 * @returns {{ fragment: DocumentFragment, update: (events: import("../core/model.js").NormalizedEvent[], now: Temporal.ZonedDateTime) => void }}
 */
export declare function renderMonthGrid({ weeks, month, view, events, options, now, eventContent, moreLinkContent, getRangeContext, checkInteraction, }: {
    weeks: Temporal.PlainDate[][];
    month: number;
    view: import("./dom.js").CalendarView;
    events: import("../core/model.js").NormalizedEvent[];
    options: {
        timeZone?: string;
        locale?: string;
        labels?: import("../core/labels.js").CalendarLabels;
        monthEventOrder?: (a: import("../core/model.js").NormalizedEvent, b: import("../core/model.js").NormalizedEvent) => number;
        monthEventLimit?: number;
    };
    eventContent?: import("./dom.js").EventContent;
    moreLinkContent?: import("./dom.js").MoreLinkContent;
    now?: Temporal.ZonedDateTime;
    getRangeContext?: (range: {
        start: unknown;
        end: unknown;
        resourceId?: string | null;
    }) => import("../core/overlaps.js").RangeContext;
    checkInteraction?: (input: {
        action: "select";
        event: import("../core/model.js").NormalizedEvent | null;
        start: unknown;
        end: unknown;
        resourceId: string | null;
        allDay?: boolean;
    }) => import("../core/policy.js").PolicyDecision;
}): {
    fragment: DocumentFragment;
    update: (events: import("../core/model.js").NormalizedEvent[], now: Temporal.ZonedDateTime) => void;
};
//# sourceMappingURL=month-grid.d.ts.map