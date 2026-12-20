/**
 * What a content hook may return. A string becomes text content, a `Node`
 * (including a `DocumentFragment`) is appended, and `null`/`undefined`
 * keeps the renderer's built-in default. Hooks never return HTML strings:
 * markup is built with DOM APIs by the application.
 *
 * @typedef {string | Node | null | undefined} ContentResult
 */
export type ContentResult = string | Node | null | undefined;
export type CalendarView = "day" | "threeDays" | "week" | "resourceDay" | "resourceThreeDays" | "month" | "list";
export type RendererState = {
    events: import("../core/model.js").NormalizedEvent[];
    now: import("temporal-polyfill").Temporal.ZonedDateTime;
};
export type CalendarRenderer = {
    fragment: DocumentFragment;
    update: (state: RendererState) => boolean;
    dispose: () => void;
};
export type EventSurface = "timeGrid" | "allDay" | "month" | "list";
export type EventContentInfo = {
    event: import("../core/model.js").NormalizedEvent;
    /**
     * civil date of the rendered segment
     */
    date: import("temporal-polyfill").Temporal.PlainDate;
    /**
     * owning column resource, or null in solo/month/list views
     */
    resource: import("../core/model.js").NormalizedResource | null;
    /**
     * past/current/future against the render instant
     */
    temporalState: import("../core/temporal.js").TemporalState;
    /**
     * configured calendar view
     */
    view: CalendarView;
    /**
     * concrete event rendering surface
     */
    surface: EventSurface;
    /**
     * the node about to receive the content
     */
    element: HTMLElement;
};
export type EventContent = (info: EventContentInfo) => ContentResult;
export type DayHeaderContentInfo = {
    date: import("temporal-polyfill").Temporal.PlainDate;
    /**
     * owning column resource, or null in solo/list views
     */
    resource: import("../core/model.js").NormalizedResource | null;
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type DayHeaderContent = (info: DayHeaderContentInfo) => ContentResult;
export type ResourceHeaderContentInfo = {
    resource: import("../core/model.js").NormalizedResource;
    /**
     * rendered dates, in column order
     */
    dates: import("temporal-polyfill").Temporal.PlainDate[];
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type ResourceHeaderContent = (info: ResourceHeaderContentInfo) => ContentResult;
export type ResourceGroupContentInfo = {
    group: import("../core/model.js").NormalizedResourceGroup;
    /**
     * members of this group, in column order
     */
    resources: Array<import("../core/model.js").NormalizedResource>;
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type ResourceGroupContent = (info: ResourceGroupContentInfo) => ContentResult;
export type CornerContentInfo = {
    /**
     * sticky header row owning this corner
     */
    corner: "group" | "resource";
    /**
     * rendered resources, in column order
     */
    resources: Array<import("../core/model.js").NormalizedResource>;
    /**
     * rendered dates, in column order
     */
    dates: import("temporal-polyfill").Temporal.PlainDate[];
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type CornerContent = (info: CornerContentInfo) => ContentResult;
export type SlotLabelContentInfo = {
    /**
     * null at the exclusive end of day (`minutes >= 1440`)
     */
    time: import("temporal-polyfill").Temporal.PlainTime | null;
    /**
     * minutes after midnight
     */
    minutes: number;
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type SlotLabelContent = (info: SlotLabelContentInfo) => ContentResult;
export type MoreLinkContentInfo = {
    date: import("temporal-polyfill").Temporal.PlainDate;
    /**
     * every event overlapping the day cell, in display order
     */
    events: Array<import("../core/model.js").NormalizedEvent>;
    /**
     * how many events the `+n more` button stands for
     */
    hidden: number;
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type MoreLinkContent = (info: MoreLinkContentInfo) => ContentResult;
export type BackgroundContentInfo = {
    background: import("../core/model.js").NormalizedBackground;
    date: import("temporal-polyfill").Temporal.PlainDate;
    /**
     * slice start on `date`, null for all-day backgrounds
     */
    start: import("temporal-polyfill").Temporal.ZonedDateTime | null;
    /**
     * slice end on `date`, null for all-day backgrounds
     */
    end: import("temporal-polyfill").Temporal.ZonedDateTime | null;
    allDay: boolean;
    /**
     * configured calendar view
     */
    view: CalendarView;
    element: HTMLElement;
};
export type BackgroundContent = (info: BackgroundContentInfo) => ContentResult;
/**
 * Supported view names. Unknown values still render through the rolling
 * fallback for backward compatibility, but they are outside the typed public
 * contract.
 *
 * @typedef {"day" | "threeDays" | "week" | "resourceDay" | "resourceThreeDays" | "month" | "list"} CalendarView
 */
/**
 * Incremental state offered to an already rendered view. Structural inputs
 * (dates, resources, options and backgrounds) still rebuild the renderer;
 * `update` is the narrow same-structure event/render-instant seam.
 *
 * @typedef {object} RendererState
 * @property {import("../core/model.js").NormalizedEvent[]} events
 * @property {import("temporal-polyfill").Temporal.ZonedDateTime} now
 */
/**
 * Common renderer ownership contract: one fragment to insert, one narrow
 * in-place update seam, and one explicit teardown. `update` returns false
 * when the renderer cannot represent the change incrementally.
 *
 * @typedef {object} CalendarRenderer
 * @property {DocumentFragment} fragment
 * @property {(state: RendererState) => boolean} update
 * @property {() => void} dispose
 */
/**
 * Concrete event rendering surface. `view` is the configured representation;
 * `surface` is where this segment is painted inside that representation.
 *
 * @typedef {"timeGrid" | "allDay" | "month" | "list"} EventSurface
 */
/**
 * @typedef {object} EventContentInfo
 * @property {import("../core/model.js").NormalizedEvent} event
 * @property {import("temporal-polyfill").Temporal.PlainDate} date civil date of the rendered segment
 * @property {import("../core/model.js").NormalizedResource | null} resource owning column resource, or null in solo/month/list views
 * @property {import("../core/temporal.js").TemporalState} temporalState past/current/future against the render instant
 * @property {CalendarView} view configured calendar view
 * @property {EventSurface} surface concrete event rendering surface
 * @property {HTMLElement} element the node about to receive the content
 */
/**
 * @typedef {(info: EventContentInfo) => ContentResult} EventContent
 */
/**
 * @typedef {object} DayHeaderContentInfo
 * @property {import("temporal-polyfill").Temporal.PlainDate} date
 * @property {import("../core/model.js").NormalizedResource | null} resource owning column resource, or null in solo/list views
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: DayHeaderContentInfo) => ContentResult} DayHeaderContent
 */
/**
 * @typedef {object} ResourceHeaderContentInfo
 * @property {import("../core/model.js").NormalizedResource} resource
 * @property {import("temporal-polyfill").Temporal.PlainDate[]} dates rendered dates, in column order
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: ResourceHeaderContentInfo) => ContentResult} ResourceHeaderContent
 */
/**
 * @typedef {object} ResourceGroupContentInfo
 * @property {import("../core/model.js").NormalizedResourceGroup} group
 * @property {Array<import("../core/model.js").NormalizedResource>} resources members of this group, in column order
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: ResourceGroupContentInfo) => ContentResult} ResourceGroupContent
 */
/**
 * Corner cell at the top-left of a resource view's sticky header stack.
 * `corner: "group"` names the optional group row, `corner: "resource"` the
 * resource row. Solo, month and list views render no corner cells and never
 * call the hook. Returning content removes the decorative `aria-hidden`
 * marker; returning nothing keeps the corner empty and hidden from assistive
 * technology.
 *
 * @typedef {object} CornerContentInfo
 * @property {"group" | "resource"} corner sticky header row owning this corner
 * @property {Array<import("../core/model.js").NormalizedResource>} resources rendered resources, in column order
 * @property {import("temporal-polyfill").Temporal.PlainDate[]} dates rendered dates, in column order
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: CornerContentInfo) => ContentResult} CornerContent
 */
/**
 * Axis label at one minute boundary. `time` is a `import("temporal-polyfill").Temporal.PlainTime`
 * inside the day and `null` only at the exclusive end of day
 * (`minutes >= 1440`): the closing boundary has no representable clock
 * time, and it must never be reported as `00:00`, which is the start of
 * the same grid. The fallback renders it as the legacy `24:00` edge.
 *
 * @typedef {object} SlotLabelContentInfo
 * @property {import("temporal-polyfill").Temporal.PlainTime | null} time null at the exclusive end of day (`minutes >= 1440`)
 * @property {number} minutes minutes after midnight
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: SlotLabelContentInfo) => ContentResult} SlotLabelContent
 */
/**
 * @typedef {object} MoreLinkContentInfo
 * @property {import("temporal-polyfill").Temporal.PlainDate} date
 * @property {Array<import("../core/model.js").NormalizedEvent>} events every event overlapping the day cell, in display order
 * @property {number} hidden how many events the `+n more` button stands for
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: MoreLinkContentInfo) => ContentResult} MoreLinkContent
 */
/**
 * @typedef {object} BackgroundContentInfo
 * @property {import("../core/model.js").NormalizedBackground} background
 * @property {import("temporal-polyfill").Temporal.PlainDate} date
 * @property {import("temporal-polyfill").Temporal.ZonedDateTime | null} start slice start on `date`, null for all-day backgrounds
 * @property {import("temporal-polyfill").Temporal.ZonedDateTime | null} end slice end on `date`, null for all-day backgrounds
 * @property {boolean} allDay
 * @property {CalendarView} view configured calendar view
 * @property {HTMLElement} element
 */
/**
 * @typedef {(info: BackgroundContentInfo) => ContentResult} BackgroundContent
 */
/**
 * A missing hook result leaves the caller free to render its default.
 *
 * @param {HTMLElement} element
 * @param {unknown} content
 */
export declare function applyContent(element: HTMLElement, content: unknown): boolean;
/**
 * @template T
 * @param {EventTarget} target
 * @param {string} name
 * @param {T} detail
 * @param {{ cancelable?: boolean }} [options]
 */
export declare function emitCalendarEvent<T>(target: EventTarget, name: string, detail: T, { cancelable }?: {
    cancelable?: boolean;
}): boolean;
/**
 * Hit-test in the same tree as the renderer so shadow hosts do not hide
 * the elements inside them.
 *
 * @param {Element} origin
 * @param {number} x
 * @param {number} y
 */
export declare function elementAtPoint(origin: Element, x: number, y: number): Element | null;
/**
 * Dispatch a cancelable context intent. When the application handles the
 * intent (`preventDefault()` on the dispatched event), the native browser
 * menu is suppressed; otherwise it is left alone.
 *
 * @param {Element} target
 * @param {object} detail
 * @param {Event} nativeEvent
 * @returns {void}
 */
export declare function dispatchContextMenu(target: Element, detail: object, nativeEvent: Event): void;
//# sourceMappingURL=dom.d.ts.map