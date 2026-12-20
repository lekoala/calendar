import { Temporal } from "temporal-polyfill";
export type ExternalDropTarget = {
    move: (x: number, y: number) => void;
    drop: (event: PointerEvent) => void;
    clear: () => void;
};
export type TimeGridHost = {
    setNowIndicatorCleanup: (cleanup: () => void) => void;
    editable?: boolean;
    isConnected: () => boolean;
    announce: (message: string) => void;
    refocusEvent: (id: string) => void;
    /**
     * canonical range context for the proposed range
     */
    getRangeContext: (range: {
        start: unknown;
        end: unknown;
        resourceId?: string | null;
    }) => import("../core/overlaps.js").RangeContext;
    /**
     * synchronous policy gate for user-originated interactions
     */
    checkInteraction: (input: {
        action: "select" | "move" | "resize" | "external";
        event: import("../core/model.js").NormalizedEvent | null;
        start: unknown;
        end: unknown;
        resourceId: string | null;
        allDay?: boolean;
    }) => import("../core/policy.js").PolicyDecision;
    commitEventMove: (input: {
        event: import("../core/model.js").NormalizedEvent;
        previous: {
            start: unknown;
            end: unknown;
            resourceId: string | null;
        };
        current: {
            start: unknown;
            end: unknown;
            resourceId: string | null;
        };
        nativeEvent: Event | null;
    }) => import("../core/model.js").NormalizedEvent | null;
    commitEventResize: (input: {
        event: import("../core/model.js").NormalizedEvent;
        previous: {
            start: unknown;
            end: unknown;
            resourceId: string | null;
        };
        current: {
            start: unknown;
            end: unknown;
            resourceId: string | null;
        };
        nativeEvent: Event | null;
    }) => import("../core/model.js").NormalizedEvent | null;
    getExternalDrag: () => {
        payload: unknown;
        meta: import("../calendar-view.js").ExternalDropMeta;
    } | null;
    clearExternalDrag: () => void;
    /**
     * changes when canonical state or configuration changes
     */
    getInteractionRevision: () => number;
    /**
     * register pointer placement callbacks for this rendered grid
     */
    setExternalDropTarget: (target: ExternalDropTarget) => void;
    /**
     * application-proposed range overlay, or null
     */
    getPreview: () => {
        start: Temporal.ZonedDateTime;
        end: Temporal.ZonedDateTime;
        resourceId: string | null;
        reason: string | null;
    } | null;
};
export type TimeGridColumn = import("../core/resources.js").TimeGridColumn;
export type TimeGridOptions = {
    slotMin: string;
    slotMax: string;
    pxPerMinute: number;
    timeZone?: string;
    /**
     * BCP 47 tag for default header/axis formatting; hooks stay authoritative
     */
    locale?: string;
    /**
     * fixed UI strings, defaulting to English
     */
    labels?: import("../core/labels.js").CalendarLabels;
    editable?: boolean;
    snapDuration?: Temporal.Duration | {
        minutes: number;
    };
    defaultTimedEventDuration?: Temporal.Duration | {
        minutes: number;
    };
    /**
     * minutes between axis labels (default 60)
     */
    slotLabelInterval?: number;
    /**
     * show the all-day lane when it has content (default true)
     */
    allDaySlot?: boolean;
    /**
     * scroll owner: "internal" (default) or the page/ancestor in "page" mode
     */
    scroll?: "internal" | "page";
};
export type ActiveSelection = {
    anchor: number;
    downX: number;
    downY: number;
    moved: boolean;
};
/**
 * @typedef {object} ExternalDropTarget
 * @property {(x: number, y: number) => void} move
 * @property {(event: PointerEvent) => void} drop
 * @property {() => void} clear
 */
/**
 * Narrow host seam between the element and the renderer. The grid never
 * touches element internals: the class injects bound callbacks, so its own
 * state and helpers can stay truly private (`#field`).
 *
 * @typedef {object} TimeGridHost
 * @property {(cleanup: () => void) => void} setNowIndicatorCleanup
 * @property {boolean} [editable]
 * @property {() => boolean} isConnected
 * @property {(message: string) => void} announce
 * @property {(id: string) => void} refocusEvent
 * @property {(range: { start: unknown, end: unknown, resourceId?: string | null }) => import("../core/overlaps.js").RangeContext} getRangeContext canonical range context for the proposed range
 * @property {(input: {
 *   action: "select" | "move" | "resize" | "external",
 *   event: import("../core/model.js").NormalizedEvent | null,
 *   start: unknown,
 *   end: unknown,
 *   resourceId: string | null,
 *   allDay?: boolean,
 * }) => import("../core/policy.js").PolicyDecision} checkInteraction synchronous policy gate for user-originated interactions
 * @property {(input: {
 *   event: import("../core/model.js").NormalizedEvent,
 *   previous: { start: unknown, end: unknown, resourceId: string | null },
 *   current: { start: unknown, end: unknown, resourceId: string | null },
 *   nativeEvent: Event | null,
 * }) => import("../core/model.js").NormalizedEvent | null} commitEventMove
 * @property {(input: {
 *   event: import("../core/model.js").NormalizedEvent,
 *   previous: { start: unknown, end: unknown, resourceId: string | null },
 *   current: { start: unknown, end: unknown, resourceId: string | null },
 *   nativeEvent: Event | null,
 * }) => import("../core/model.js").NormalizedEvent | null} commitEventResize
 * @property {() => { payload: unknown, meta: import("../calendar-view.js").ExternalDropMeta } | null} getExternalDrag
 * @property {() => void} clearExternalDrag
 * @property {() => number} getInteractionRevision changes when canonical state or configuration changes
 * @property {(target: ExternalDropTarget) => void} setExternalDropTarget register pointer placement callbacks for this rendered grid
 * @property {() => { start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime, resourceId: string | null, reason: string | null } | null} getPreview application-proposed range overlay, or null
 */
/** @typedef {import("../core/resources.js").TimeGridColumn} TimeGridColumn */
/**
 * @typedef {object} TimeGridOptions
 * @property {string} slotMin
 * @property {string} slotMax
 * @property {number} pxPerMinute
 * @property {string} [timeZone]
 * @property {string} [locale] BCP 47 tag for default header/axis formatting; hooks stay authoritative
 * @property {import("../core/labels.js").CalendarLabels} [labels] fixed UI strings, defaulting to English
 * @property {boolean} [editable]
 * @property {Temporal.Duration | { minutes: number }} [snapDuration]
 * @property {Temporal.Duration | { minutes: number }} [defaultTimedEventDuration]
 * @property {number} [slotLabelInterval] minutes between axis labels (default 60)
 * @property {boolean} [allDaySlot] show the all-day lane when it has content (default true)
 * @property {"internal" | "page"} [scroll] scroll owner: "internal" (default) or the page/ancestor in "page" mode
 */
/**
 * @typedef {object} ActiveSelection
 * @property {number} anchor
 * @property {number} downX
 * @property {number} downY
 * @property {boolean} moved
 */
/**
 * @param {object} input
 * @param {Temporal.PlainDate[]} input.dates
 * @param {import("../core/model.js").NormalizedResource[]} input.resources
 * @param {import("./dom.js").CalendarView} [input.view] configured view; resource columns derive only when it is a resource view
 * @param {import("../core/model.js").NormalizedResourceGroup[]} [input.resourceGroups] one-level visual grouping; group order wins over the `resources` array order
 * @param {import("../core/model.js").NormalizedEvent[]} input.events
 * @param {import("../core/model.js").NormalizedBackground[]} input.backgrounds
 * @param {TimeGridOptions} input.options
 * @param {Temporal.ZonedDateTime} [input.now] render instant, cached by the element; falls back to `Temporal.Now`
 * @param {TimeGridHost} input.host
 * @param {import("./dom.js").EventContent} [input.eventContent]
 * @param {import("./dom.js").DayHeaderContent} [input.dayHeaderContent]
 * @param {import("./dom.js").ResourceHeaderContent} [input.resourceHeaderContent]
 * @param {import("./dom.js").ResourceGroupContent} [input.resourceGroupContent]
 * @param {import("./dom.js").CornerContent} [input.cornerContent]
 * @param {import("./dom.js").SlotLabelContent} [input.slotLabelContent]
 * @returns {import("./dom.js").CalendarRenderer}
 */
export declare function renderTimeGrid({ dates, resources, view, resourceGroups, events, backgrounds, options, now, host, eventContent, dayHeaderContent, resourceHeaderContent, resourceGroupContent, cornerContent, slotLabelContent, }: {
    dates: Temporal.PlainDate[];
    resources: import("../core/model.js").NormalizedResource[];
    view?: import("./dom.js").CalendarView;
    resourceGroups?: import("../core/model.js").NormalizedResourceGroup[];
    events: import("../core/model.js").NormalizedEvent[];
    backgrounds: import("../core/model.js").NormalizedBackground[];
    options: TimeGridOptions;
    now?: Temporal.ZonedDateTime;
    host: TimeGridHost;
    eventContent?: import("./dom.js").EventContent;
    dayHeaderContent?: import("./dom.js").DayHeaderContent;
    resourceHeaderContent?: import("./dom.js").ResourceHeaderContent;
    resourceGroupContent?: import("./dom.js").ResourceGroupContent;
    cornerContent?: import("./dom.js").CornerContent;
    slotLabelContent?: import("./dom.js").SlotLabelContent;
}): import("./dom.js").CalendarRenderer;
//# sourceMappingURL=time-grid.d.ts.map