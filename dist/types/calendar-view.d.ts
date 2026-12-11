import { Temporal } from "temporal-polyfill";
export type EventSourceQuery = {
    start: Temporal.PlainDate;
    end: Temporal.PlainDate;
    /**
     * rendered resource ids at request start; application-owned selection/filter criteria stay in the source closure
     */
    resourceIds: string[];
    signal: AbortSignal;
    calendar: CalendarViewElement;
};
export type CalendarData = {
    events?: import("./core/model.js").EventInput[];
    backgrounds?: import("./core/model.js").BackgroundInput[];
    resources?: import("./core/model.js").ResourceInput[];
};
export type SourceScope = Pick<EventSourceQuery, "start" | "end" | "resourceIds"> & {
    timeZone: string;
    source: CalendarConfig["source"];
    eventSource: CalendarConfig["eventSource"];
    backgroundSource: CalendarConfig["backgroundSource"];
};
export type CalendarConfig = {
    timeZone?: string;
    /**
     * BCP 47 tag for default header/axis formatting and `firstDay` suggestion; content hooks stay authoritative
     */
    locale?: string;
    /**
     * fixed UI strings merged over the English defaults
     */
    labels?: Partial<import("./core/labels.js").CalendarLabels>;
    pxPerMinute?: number;
    snapDuration?: Temporal.Duration | {
        minutes: number;
    };
    defaultTimedEventDuration?: Temporal.Duration | {
        minutes: number;
    };
    /**
     * month-only comparator; ties use start instant then source order
     */
    monthEventOrder?: (a: import("./core/model.js").NormalizedEvent, b: import("./core/model.js").NormalizedEvent) => number;
    /**
     * event chips per month day cell before `+n more`
     */
    monthEventLimit?: number;
    /**
     * first weekday of a civil week, ISO 1-7 (default 1, Monday)
     */
    firstDay?: number;
    /**
     * weekdays never rendered, ISO 1-7
     */
    hiddenDays?: number[];
    /**
     * visible days for rolling views (`day`, `threeDays`, `resourceDay`, `resourceThreeDays`, `list`); ignored by `week` and `month`
     */
    dayCount?: number;
    /**
     * minutes between time axis labels (default 60)
     */
    slotLabelInterval?: number;
    editable?: boolean;
    /**
     * show the all-day lane in time grids when it has content (default true)
     */
    allDaySlot?: boolean;
    /**
     * render backgrounds as inert rows in the list view: `true` for all, a predicate to choose (default false)
     */
    listBackgrounds?: boolean | ((background: import("./core/model.js").NormalizedBackground) => boolean);
    /**
     * combined range-scoped data source; mutually exclusive with `eventSource`/`backgroundSource`
     */
    source?: (query: EventSourceQuery) => Promise<CalendarData>;
    /**
     * legacy event-only source, kept for compatibility
     */
    eventSource?: (query: EventSourceQuery) => Promise<unknown[]>;
    /**
     * legacy background-only source, kept for compatibility
     */
    backgroundSource?: (query: EventSourceQuery) => Promise<unknown[]>;
    eventContent?: import("./render/dom.js").EventContent;
    dayHeaderContent?: import("./render/dom.js").DayHeaderContent;
    resourceHeaderContent?: import("./render/dom.js").ResourceHeaderContent;
    resourceGroupContent?: import("./render/dom.js").ResourceGroupContent;
    slotLabelContent?: import("./render/dom.js").SlotLabelContent;
    moreLinkContent?: import("./render/dom.js").MoreLinkContent;
    /**
     * content of a list background row (`listBackgrounds`)
     */
    backgroundContent?: import("./render/dom.js").BackgroundContent;
    /**
     * synchronous gate for user-originated interactions (pointer, keyboard, external drop, selection); programmatic mutations never consult it
     */
    interactionPolicy?: (decision: InteractionPolicyInput) => boolean | string | null | undefined;
};
export type RenderReason = "events-updated" | "structure";
export type InteractionPolicyInput = {
    /**
     * the proposed interaction; `select` and `external` carry no existing event
     */
    action: "select" | "move" | "resize" | "external";
    /**
     * the acted-on event, or null for select/external
     */
    event: import("./core/model.js").NormalizedEvent | null;
    /**
     * the proposed placement
     */
    target: InteractionPolicyTarget;
    /**
     * canonical range context of the proposed range
     */
    context: import("./core/overlaps.js").RangeContext;
    /**
     * the moment the decision is taken
     */
    now: Temporal.ZonedDateTime;
};
export type InteractionPolicyTarget = {
    /**
     * proposed range start (zoned timed, civil all-day)
     */
    start: unknown;
    /**
     * proposed range end (zoned timed, civil all-day)
     */
    end: unknown;
    /**
     * winner civil date
     */
    date: Temporal.PlainDate;
    /**
     * proposed start as an instant for timed ranges, null for all-day
     */
    time: Temporal.ZonedDateTime | null;
    /**
     * proposed resource, or null
     */
    resourceId: string | null;
    /**
     * true for all-day lane placements
     */
    allDay: boolean;
};
export type ExternalDropMeta = {
    /**
     * preview length in the time grid (defaults to `defaultTimedEventDuration`)
     */
    duration?: Temporal.Duration | {
        minutes: number;
    } | number;
    /**
     * force the all-day lane as the target
     */
    allDay?: boolean;
    /**
     * preview label
     */
    title?: string;
    /**
     * application policy on the target; a string is the refusal reason
     */
    validate?: (target: {
        date: Temporal.PlainDate;
        time: Temporal.ZonedDateTime | null;
        resourceId: string | null;
        allDay: boolean;
    }) => boolean | string | null | undefined;
};
export type ExternalDropEntry = {
    payload: unknown;
    meta: ExternalDropMeta;
    wasDraggable: boolean;
    onStart: (event: DragEvent) => void;
    onEnd: () => void;
    onPointerDown: (event: PointerEvent) => void;
    onClick: (event: MouseEvent) => void;
};
/**
 * Civil date helpers shared with the main grid, exposed for external
 * navigators (mini-calendars, custom headers). One object with two access
 * paths: ESM `import { dates } from "…"`, and classic scripts
 * `customElements.get("calendar-view").dates` — the element static is the
 * very same reference, so nothing is re-wrapped.
 *
 * @type {{
 *   getMonthWeeks(
 *     date: Temporal.PlainDate | string,
 *     options?: { firstDay?: number, hiddenDays?: Iterable<number>, locale?: string },
 *   ): Temporal.PlainDate[][],
 *   startOfWeek(date: Temporal.PlainDate | string, firstDay?: number): Temporal.PlainDate,
 *   toPlainDate(value: Temporal.PlainDate | string): Temporal.PlainDate,
 *   getViewRange(
 *     date: Temporal.PlainDate | string,
 *     view: string,
 *     options?: import("./core/dates.js").DateDerivationOptions,
 *   ): { start: Temporal.PlainDate, end: Temporal.PlainDate },
 *   getVisibleDates(
 *     date: Temporal.PlainDate | string,
 *     view: string,
 *     options?: import("./core/dates.js").DateDerivationOptions,
 *   ): Temporal.PlainDate[],
 *   stepAnchor(
 *     date: Temporal.PlainDate | string,
 *     view: string,
 *     direction: -1 | 1,
 *     options?: import("./core/dates.js").DateDerivationOptions,
 *   ): Temporal.PlainDate,
 * }}
 */
export declare const dates: {
    getMonthWeeks(date: Temporal.PlainDate | string, options?: {
        firstDay?: number;
        hiddenDays?: Iterable<number>;
        locale?: string;
    }): Temporal.PlainDate[][];
    startOfWeek(date: Temporal.PlainDate | string, firstDay?: number): Temporal.PlainDate;
    toPlainDate(value: Temporal.PlainDate | string): Temporal.PlainDate;
    getViewRange(date: Temporal.PlainDate | string, view: string, options?: import("./core/dates.js").DateDerivationOptions): {
        start: Temporal.PlainDate;
        end: Temporal.PlainDate;
    };
    getVisibleDates(date: Temporal.PlainDate | string, view: string, options?: import("./core/dates.js").DateDerivationOptions): Temporal.PlainDate[];
    stepAnchor(date: Temporal.PlainDate | string, view: string, direction: -1 | 1, options?: import("./core/dates.js").DateDerivationOptions): Temporal.PlainDate;
};
export declare class CalendarViewElement extends HTMLElement {
    #private;
    static observedAttributes: string[];
    /** Pass-through for the shared civil helpers, same reference as the ESM `dates` export. */
    static dates: {
        getMonthWeeks(date: Temporal.PlainDate | string, options?: {
            firstDay?: number;
            hiddenDays?: Iterable<number>;
            locale?: string;
        }): Temporal.PlainDate[][];
        startOfWeek(date: Temporal.PlainDate | string, firstDay?: number): Temporal.PlainDate;
        toPlainDate(value: Temporal.PlainDate | string): Temporal.PlainDate;
        getViewRange(date: Temporal.PlainDate | string, view: string, options?: import("./core/dates.js").DateDerivationOptions): {
            start: Temporal.PlainDate;
            end: Temporal.PlainDate;
        };
        getVisibleDates(date: Temporal.PlainDate | string, view: string, options?: import("./core/dates.js").DateDerivationOptions): Temporal.PlainDate[];
        stepAnchor(date: Temporal.PlainDate | string, view: string, direction: -1 | 1, options?: import("./core/dates.js").DateDerivationOptions): Temporal.PlainDate;
    };
    connectedCallback(): void;
    disconnectedCallback(): void;
    /** @param {string} name */
    attributeChangedCallback(name: string): void;
    /**
     * @param {Partial<CalendarConfig>} [options]
     * @returns {this}
     */
    configure(options?: Partial<CalendarConfig>): this;
    get view(): string;
    /** @param {string} value */
    set view(value: string);
    /**
     * Anchor date as a `Temporal.PlainDate`. A malformed `date` attribute falls
     * back to today in the configured zone and warns once instead of throwing
     * inside the render frame and leaving a stale tree behind.
     *
     * @returns {Temporal.PlainDate}
     */
    get date(): Temporal.PlainDate;
    /** @param {Temporal.PlainDate | string} value */
    set date(value: Temporal.PlainDate | string);
    get events(): import("./core/model.js").EventInput[] | null | undefined;
    /** @param {import("./core/model.js").EventInput[] | null | undefined} value */
    set events(value: import("./core/model.js").EventInput[] | null | undefined);
    get resources(): import("./core/model.js").ResourceInput[] | null | undefined;
    /** @param {import("./core/model.js").ResourceInput[] | null | undefined} value */
    set resources(value: import("./core/model.js").ResourceInput[] | null | undefined);
    get resourceGroups(): import("./core/model.js").ResourceGroupInput[] | null | undefined;
    /** @param {import("./core/model.js").ResourceGroupInput[] | null | undefined} value */
    set resourceGroups(value: import("./core/model.js").ResourceGroupInput[] | null | undefined);
    get backgrounds(): import("./core/model.js").BackgroundInput[] | null | undefined;
    /** @param {import("./core/model.js").BackgroundInput[] | null | undefined} value */
    set backgrounds(value: import("./core/model.js").BackgroundInput[] | null | undefined);
    /**
     * Atomically replace the collections present in `data`. Every present
     * collection is normalized before any state is published: an invalid payload
     * throws and leaves events, backgrounds and resources untouched. Absent
     * properties are not concerned by the publication.
     *
     * @param {CalendarData} data
     * @returns {this}
     */
    setData(data: CalendarData): this;
    /**
     * @param {string} view
     * @returns {void}
     */
    setView(view: string): void;
    /**
     * Moves the anchor date, then returns the source reload it triggered, so
     * callers that must act on the loaded state (like `reveal()`) can await a
     * single load instead of firing a second one. Ignoring the return keeps
     * the previous fire-and-forget behavior.
     *
     * @param {Temporal.PlainDate | string} value
     * @returns {Promise<void>}
     */
    gotoDate(value: Temporal.PlainDate | string): Promise<void>;
    getVisibleRange(): {
        start: Temporal.PlainDate;
        end: Temporal.PlainDate;
    };
    /**
     * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
     */
    prev(): Promise<void>;
    /**
     * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
     */
    next(): Promise<void>;
    /**
     * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
     */
    today(): Promise<void>;
    /**
     * Scrolls the time-grid body so `value` sits at the top of the viewport.
     * Charitable before the first render: a call during page init — before any
     * rAF-rendered scroller exists — records the target and applies it on the
     * post-render seam (last write wins). The return is always the requested
     * offset in pixels, whether or not it has been applied yet.
     *
     * @param {Temporal.PlainTime | string} value
     * @returns {number}
     */
    scrollToTime(value: Temporal.PlainTime | string): number;
    /**
     * @param {string | number} id
     * @returns {import("./core/model.js").NormalizedEvent | null}
     */
    getEventById(id: string | number): import("./core/model.js").NormalizedEvent | null;
    /**
     * Paints an application-proposed timed range as a read-only overlay with
     * the real event geometry (server slot proposals, an armed placement
     * target). Timed bounds only — the exact same canonical normalization as
     * events, so the preview accepts and rejects exactly what an event would.
     * Read-only render state: no dispatch, no policy check, no focus; it
     * repaints on every render until replaced or cleared, and paints nothing
     * where the current view cannot represent it (other views, hidden
     * resources, out-of-range days). `reason` marks the proposal as refused:
     * the overlay takes the invalid style and exposes the reason like an
     * interaction ghost, so a proposed target the application would reject
     * reads as such before it is ever committed.
     *
     * @param {{ start: unknown, end: unknown, resourceId?: string | null, reason?: string | null }} range
     * @returns {void}
     */
    previewRange(range: {
        start: unknown;
        end: unknown;
        resourceId?: string | null;
        reason?: string | null;
    }): void;
    /**
     * Removes the range overlay set by `previewRange()`. No render when there
     * is nothing to clear.
     *
     * @returns {void}
     */
    clearPreview(): void;
    /**
     * In-range reveal: scrolls to an event that belongs to the current
     * rendered state, optionally highlights it and moves focus to it. Never
     * navigates and never reloads sources — out-of-range anchors are the
     * `reveal()` job.
     *
     * `true` means the event exists in canonical state, its date belongs to
     * the current rendered range, and the reveal has been scheduled (the
     * visuals ride the `afterRender` seam when a render is still pending). It
     * does not guarantee that the current view renders a DOM node for the
     * event; for example, a month event hidden behind `+n more` remains
     * hidden. `false` means the event is unknown or its date is outside the
     * current rendered range.
     *
     * @param {string | number} id
     * @param {{ focus?: boolean, highlight?: boolean }} [options]
     * @returns {boolean}
     */
    revealEvent(id: string | number, options?: {
        focus?: boolean;
        highlight?: boolean;
    }): boolean;
    /**
     * Out-of-range reveal for external anchors such as search results: the
     * anchor knows where the event lives, so the calendar navigates there
     * (`gotoDate`, awaited as a single load), waits for sources, then reveals
     * through the same node path as `revealEvent()`. No data waiter and no
     * scanning of unseen periods. It shares `revealEvent()`'s boolean
     * contract once navigation and loading settled: `true` means the
     * navigation/loading won and the reveal was scheduled, not that the view
     * necessarily renders a node (a month event behind `+n more` stays
     * hidden — opening it is application business). A concurrent navigation
     * winning meanwhile resolves `false`.
     *
     * @param {{ eventId: string | number, date?: Temporal.PlainDate | string, start?: unknown, focus?: boolean, highlight?: boolean }} input
     * @returns {Promise<boolean>}
     */
    reveal(input: {
        eventId: string | number;
        date?: Temporal.PlainDate | string;
        start?: unknown;
        focus?: boolean;
        highlight?: boolean;
    }): Promise<boolean>;
    /**
     * Public read surface over canonical state: events (and optionally
     * backgrounds) overlapping `{ start, end }`, in paint order, or `[]`.
     * Comparison is by absolute instant over half-open ranges; `resourceIds`
     * scopes by resource (`[]` means no filter, resource-less backgrounds are
     * global and match any scope); `filter({ kind, event, background })`
     * narrows further without reading class arrays.
     *
     * @param {{ start: unknown, end: unknown }} range
     * @param {{ resourceIds?: Array<string | number>, includeBackgrounds?: boolean, filter?: (entry: { kind: "event" | "background", event?: import("./core/model.js").NormalizedEvent, background?: import("./core/model.js").NormalizedBackground }) => boolean }} [options]
     * @returns {Array<import("./core/model.js").NormalizedEvent | import("./core/model.js").NormalizedBackground>}
     */
    getEventOverlaps(range: {
        start: unknown;
        end: unknown;
    }, options?: {
        resourceIds?: Array<string | number>;
        includeBackgrounds?: boolean;
        filter?: (entry: {
            kind: "event" | "background";
            event?: import("./core/model.js").NormalizedEvent;
            background?: import("./core/model.js").NormalizedBackground;
        }) => boolean;
    }): Array<import("./core/model.js").NormalizedEvent | import("./core/model.js").NormalizedBackground>;
    /**
     * Canonical range context over canonical state: what `{ start, end }`
     * touches. `events.overlapping` is a plain intersection;
     * `backgrounds.covering` fully wraps the range while
     * `backgrounds.overlapping` merely intersects it. Comparison is by
     * absolute instant over half-open ranges; a nullish `resourceId` means no
     * filter, resource-less backgrounds are global and match any scope.
     *
     * This is the single definition of "context": interaction intents attach
     * snapshots produced here to their `detail.context`. Geometry only — when
     * several backgrounds cover the same range, priority stays
     * application-side.
     *
     * @param {{ start: unknown, end: unknown, resourceId?: string | null }} range
     * @returns {import("./core/overlaps.js").RangeContext}
     */
    getRangeContext(range: {
        start: unknown;
        end: unknown;
        resourceId?: string | null;
    }): import("./core/overlaps.js").RangeContext;
    /**
     * Single evaluation path for user-originated interactions (pointer,
     * keyboard, external drop, selection). Resolves the canonical context of
     * the proposed range, takes a fresh `now`, and normalizes the application
     * answer to `{ ok, reason }`. Strictly synchronous: server validation
     * stays in the commit/revert path. Programmatic mutations
     * (`moveEvent`/`resizeEvent`/`removeEvent`) never call this.
     *
     * @param {object} input
     * @param {"select" | "move" | "resize" | "external"} input.action
     * @param {import("./core/model.js").NormalizedEvent | null} input.event
     * @param {unknown} input.start proposed range start
     * @param {unknown} input.end proposed range end
     * @param {string | null} input.resourceId
     * @param {boolean} [input.allDay]
     * @returns {import("./core/policy.js").PolicyDecision}
     */
    checkInteraction({ action, event, start, end, resourceId, allDay }: {
        action: "select" | "move" | "resize" | "external";
        event: import("./core/model.js").NormalizedEvent | null;
        start: unknown;
        end: unknown;
        resourceId: string | null;
        allDay?: boolean;
    }): import("./core/policy.js").PolicyDecision;
    /**
     * Non-pointer equivalent of dragging an event. Runs the same optimistic
     * commit as the pointer path, so keyboard and application commands share
     * one contract.
     *
     * @param {string | number} id
     * @param {{ start?: unknown, end?: unknown, resourceId?: string | number | null }} current
     * @returns {import("./core/model.js").NormalizedEvent | null}
     */
    moveEvent(id: string | number, current: {
        start?: unknown;
        end?: unknown;
        resourceId?: string | number | null;
    }): import("./core/model.js").NormalizedEvent | null;
    /**
     * Non-pointer equivalent of resizing an event. Runs the same optimistic
     * commit as the pointer path.
     *
     * @param {string | number} id
     * @param {{ start?: unknown, end?: unknown }} current
     * @returns {import("./core/model.js").NormalizedEvent | null}
     */
    resizeEvent(id: string | number, current: {
        start?: unknown;
        end?: unknown;
    }): import("./core/model.js").NormalizedEvent | null;
    /**
     * @param {import("./core/model.js").EventInput} event
     * @returns {import("./core/model.js").NormalizedEvent}
     */
    addEvent(event: import("./core/model.js").EventInput): import("./core/model.js").NormalizedEvent;
    /**
     * Merge an update over the stored event. A field the payload omits keeps its
     * previous value; a field it provides — including an explicit `null` or
     * `undefined` — replaces or clears it. The range and `allDay` fall back to
     * the stored event when omitted, so a partial echo neither throws on a
     * missing range nor flips a civil event to timed.
     *
     * @param {import("./core/model.js").EventInput} event
     * @returns {import("./core/model.js").NormalizedEvent}
     */
    updateEvent(event: import("./core/model.js").EventInput): import("./core/model.js").NormalizedEvent;
    /**
     * @param {string | number} id
     * @returns {boolean}
     */
    removeEvent(id: string | number): boolean;
    /**
     * Register an application-owned element as an external drop source
     * (external placement). The element becomes
     * `draggable`; while it is dragged over the rendered grid, the core draws
     * a placement preview from `meta` and, on a real drop, dispatches
     * `calendar:externaldrop` with the opaque `payload` and the resolved
     * target anchor. The calendar never interprets the payload.
     * Mouse placement follows captured pointer frames; native HTML5 drag
     * events are also supported. Touch/keyboard placement stays application-owned.
     *
     * @param {HTMLElement} element
     * @param {unknown} payload opaque to the calendar
     * @param {ExternalDropMeta} [meta]
     * @returns {this}
     */
    addExternalDrop(element: HTMLElement, payload: unknown, meta?: ExternalDropMeta): this;
    /**
     * @param {HTMLElement} element
     * @returns {boolean} true when a source was removed
     */
    removeExternalDrop(element: HTMLElement): boolean;
    refetchEvents(): Promise<void>;
}
//# sourceMappingURL=calendar-view.d.ts.map