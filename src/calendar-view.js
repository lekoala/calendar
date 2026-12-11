import { Temporal } from "temporal-polyfill";
import {
  durationMinutes,
  getMonthWeeks,
  getViewRange,
  getViewRenderer,
  getVisibleDates,
  isKnownView,
  isResourceView,
  minutesFromMidnight,
  resolveLocale,
  resolveSlotBounds,
  startOfWeek,
  stepAnchor,
  toPlainDate,
} from "./core/dates.js";
import { resolveLabels } from "./core/labels.js";
import { listedBackgrounds } from "./core/list-rows.js";
import {
  isInvalidCivilRange,
  isInvertedRange,
  isMovable,
  isResizable,
  normalizeBackground,
  normalizeCollection,
  normalizeEvent,
  normalizeRangeBound,
  normalizeResource,
  normalizeResourceGroup,
} from "./core/model.js";
import { queryOverlaps, queryRangeContext } from "./core/overlaps.js";
import { normalizePolicyDecision } from "./core/policy.js";
import { describeEvent, instantRangeOf, toZonedDateTime } from "./core/slicing.js";
import { nextStateChangeMs } from "./core/temporal.js";
import { emitCalendarEvent } from "./render/dom.js";
import { renderList } from "./render/list.js";
import { renderMonthGrid } from "./render/month-grid.js";
import { observeStickyHeaders } from "./render/sticky-headers.js";
import { renderTimeGrid } from "./render/time-grid.js";

/**
 * @typedef {object} EventSourceQuery
 * @property {Temporal.PlainDate} start
 * @property {Temporal.PlainDate} end
 * @property {string[]} resourceIds rendered resource ids at request start; application-owned selection/filter criteria stay in the source closure
 * @property {AbortSignal} signal
 * @property {CalendarViewElement} calendar
 */

/**
 * Data collections published atomically. An absent property leaves that
 * collection untouched; a present property must be a valid array and replaces
 * the whole collection.
 *
 * @typedef {object} CalendarData
 * @property {import("./core/model.js").EventInput[]} [events]
 * @property {import("./core/model.js").BackgroundInput[]} [backgrounds]
 * @property {import("./core/model.js").ResourceInput[]} [resources]
 */

/**
 * @typedef {Pick<EventSourceQuery, "start" | "end" | "resourceIds"> & {
 *   timeZone: string,
 *   source: CalendarConfig["source"],
 *   eventSource: CalendarConfig["eventSource"],
 *   backgroundSource: CalendarConfig["backgroundSource"],
 * }} SourceScope
 */

/**
 * @param {SourceScope} a
 * @param {SourceScope} b
 */
function sameSourceScope(a, b) {
  return (
    a.source === b.source &&
    a.eventSource === b.eventSource &&
    a.backgroundSource === b.backgroundSource &&
    a.timeZone === b.timeZone &&
    a.start.equals(b.start) &&
    a.end.equals(b.end) &&
    a.resourceIds.length === b.resourceIds.length &&
    a.resourceIds.every((id, index) => id === b.resourceIds[index])
  );
}

/**
 * Entry validation for `configure()`: invalid options fail synchronously at
 * configuration time instead of surfacing as a crashed or wedged render on
 * the next frame. Attributes keep their softer path (warn/fallback) because
 * markup cannot throw; everything set from code is held to this contract —
 * with explicit types, not coercion: `pxPerMinute: true` or `dayCount: "7"`
 * are rejected, never reinterpreted through `Number(...)`.
 *
 * @param {string} name
 * @param {unknown} value
 * @returns {void}
 */
function requirePositiveNumber(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`configure: ${name} must be a finite number > 0`);
  }
}

/**
 * Durations are accepted as `Temporal.Duration` or `{ minutes: number }`
 * and must resolve to a *positive integer* number of minutes without a
 * relative-to anchor. Whole minutes are the contract because every
 * consumer adds `{ minutes }` fields, which Temporal requires to be
 * integers: a 90-second snap step would throw mid-interaction instead of
 * failing here. Calendar-unit durations (`{ months: 1 }`) are rejected
 * for the same reason.
 *
 * @param {string} name
 * @param {unknown} value
 * @returns {void}
 */
function requireDuration(name, value) {
  const shapeOk =
    value instanceof Temporal.Duration ||
    (value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      typeof (/** @type {{ minutes?: unknown }} */ (value).minutes) === "number");
  if (!shapeOk) {
    throw new TypeError(`configure: ${name} must be a Temporal.Duration or { minutes: number }`);
  }
  /** @type {number} */
  let minutes;
  try {
    minutes = durationMinutes(/** @type {Temporal.Duration | { minutes: number }} */ (value));
  } catch {
    throw new TypeError(`configure: ${name} must be a Temporal.Duration or { minutes: number }`);
  }
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new TypeError(`configure: ${name} must resolve to a positive whole number of minutes`);
  }
}

/**
 * Validate the fields of a `configure()` payload that have a numeric,
 * duration, zone or callable contract. `null`/`undefined` clear a field
 * back to its default, so they are always accepted.
 *
 * @param {Partial<CalendarConfig>} options
 * @returns {void}
 */
function validateConfigOptions(options) {
  const present = (/** @type {string} */ name) =>
    name in options && options[/** @type {keyof CalendarConfig} */ (name)] != null;
  if (present("pxPerMinute")) requirePositiveNumber("pxPerMinute", options.pxPerMinute);
  if (present("slotLabelInterval")) requirePositiveNumber("slotLabelInterval", options.slotLabelInterval);
  if (present("snapDuration")) requireDuration("snapDuration", options.snapDuration);
  if (present("defaultTimedEventDuration")) {
    requireDuration("defaultTimedEventDuration", options.defaultTimedEventDuration);
  }
  if (present("monthEventLimit")) {
    const limit = options.monthEventLimit;
    if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 0) {
      throw new TypeError("configure: monthEventLimit must be a safe integer >= 0");
    }
  }
  if (present("dayCount")) {
    // A safe positive integer is the whole contract: it is what guarantees
    // the rolling date collector terminates. No business ceiling is imposed.
    const count = options.dayCount;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 1) {
      throw new TypeError("configure: dayCount must be a safe integer >= 1");
    }
  }
  if (present("firstDay")) {
    const day = options.firstDay;
    if (typeof day !== "number" || !Number.isSafeInteger(day) || day < 0 || day > 7) {
      throw new TypeError("configure: firstDay must be an ISO weekday 1-7 (0 is Sunday)");
    }
  }
  if (present("hiddenDays")) {
    const days = options.hiddenDays;
    if (
      !Array.isArray(days) ||
      days.some((day) => typeof day !== "number" || !Number.isSafeInteger(day) || day < 0 || day > 7)
    ) {
      throw new TypeError("configure: hiddenDays must be an array of ISO weekdays 0-7");
    }
  }
  if (present("editable") && typeof options.editable !== "boolean") {
    throw new TypeError("configure: editable must be a boolean");
  }
  if (present("allDaySlot") && typeof options.allDaySlot !== "boolean") {
    throw new TypeError("configure: allDaySlot must be a boolean");
  }
  if (
    present("listBackgrounds") &&
    typeof options.listBackgrounds !== "boolean" &&
    typeof options.listBackgrounds !== "function"
  ) {
    throw new TypeError("configure: listBackgrounds must be a boolean or a predicate function");
  }
  if (present("timeZone")) {
    const zone = options.timeZone;
    if (typeof zone !== "string" || zone === "") {
      throw new TypeError("configure: timeZone must be a non-empty IANA time zone string");
    }
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
    } catch {
      throw new TypeError(`configure: timeZone "${zone}" is not a valid IANA time zone`);
    }
  }
  if (present("locale")) {
    const locale = options.locale;
    if (typeof locale !== "string") {
      throw new TypeError("configure: locale must be a BCP 47 string");
    }
    // Blank stays valid: it means "no locale" (the runtime default), which
    // is what `resolveLocale` has always done with empty values. A
    // non-blank malformed tag (`not_a_locale`, `en_US`) would otherwise
    // pass here and throw a RangeError from `toLocaleString` mid-render.
    if (locale.trim() !== "") {
      try {
        new Intl.DateTimeFormat(locale.trim());
      } catch {
        throw new TypeError(`configure: locale "${locale}" is not a valid BCP 47 language tag`);
      }
    }
  }
  if (present("labels") && (typeof options.labels !== "object" || Array.isArray(options.labels))) {
    throw new TypeError("configure: labels must be an object");
  }
  const callables = [
    "source",
    "eventSource",
    "backgroundSource",
    "eventContent",
    "dayHeaderContent",
    "resourceHeaderContent",
    "resourceGroupContent",
    "slotLabelContent",
    "moreLinkContent",
    "backgroundContent",
    "interactionPolicy",
    "monthEventOrder",
  ];
  for (const name of callables) {
    if (present(name) && typeof options[/** @type {keyof CalendarConfig} */ (name)] !== "function") {
      throw new TypeError(`configure: ${name} must be a function`);
    }
  }
}

/**
 * @typedef {object} CalendarConfig
 * @property {string} [timeZone]
 * @property {string} [locale] BCP 47 tag for default header/axis formatting and `firstDay` suggestion; content hooks stay authoritative
 * @property {Partial<import("./core/labels.js").CalendarLabels>} [labels] fixed UI strings merged over the English defaults
 * @property {number} [pxPerMinute]
 * @property {Temporal.Duration | { minutes: number }} [snapDuration]
 * @property {Temporal.Duration | { minutes: number }} [defaultTimedEventDuration]
 * @property {(a: import("./core/model.js").NormalizedEvent, b: import("./core/model.js").NormalizedEvent) => number} [monthEventOrder] month-only comparator; ties use start instant then source order
 * @property {number} [monthEventLimit] event chips per month day cell before `+n more`
 * @property {number} [firstDay] first weekday of a civil week, ISO 1-7 (default 1, Monday)
 * @property {number[]} [hiddenDays] weekdays never rendered, ISO 1-7
 * @property {number} [dayCount] visible days for rolling views (`day`, `threeDays`, `resourceDay`, `resourceThreeDays`, `list`); ignored by `week` and `month`
 * @property {number} [slotLabelInterval] minutes between time axis labels (default 60)
 * @property {boolean} [editable]
 * @property {boolean} [allDaySlot] show the all-day lane in time grids when it has content (default true)
 * @property {boolean | ((background: import("./core/model.js").NormalizedBackground) => boolean)} [listBackgrounds] render backgrounds as inert rows in the list view: `true` for all, a predicate to choose (default false)
 * @property {(query: EventSourceQuery) => Promise<CalendarData>} [source] combined range-scoped data source; mutually exclusive with `eventSource`/`backgroundSource`
 * @property {(query: EventSourceQuery) => Promise<unknown[]>} [eventSource] legacy event-only source, kept for compatibility
 * @property {(query: EventSourceQuery) => Promise<unknown[]>} [backgroundSource] legacy background-only source, kept for compatibility
 * @property {import("./render/dom.js").EventContent} [eventContent]
 * @property {import("./render/dom.js").DayHeaderContent} [dayHeaderContent]
 * @property {import("./render/dom.js").ResourceHeaderContent} [resourceHeaderContent]
 * @property {import("./render/dom.js").ResourceGroupContent} [resourceGroupContent]
 * @property {import("./render/dom.js").SlotLabelContent} [slotLabelContent]
 * @property {import("./render/dom.js").MoreLinkContent} [moreLinkContent]
 * @property {import("./render/dom.js").BackgroundContent} [backgroundContent] content of a list background row (`listBackgrounds`)
 * @property {(decision: InteractionPolicyInput) => boolean | string | null | undefined} [interactionPolicy] synchronous gate for user-originated interactions (pointer, keyboard, external drop, selection); programmatic mutations never consult it
 */

/**
 * Why a render was requested. Only `events-updated` currently allows the
 * renderer to reconcile an existing subtree in place; every other reason
 * rebuilds it.
 *
 * @typedef {"events-updated" | "structure"} RenderReason
 */

/**
 * Input for the dynamic interaction policy.
 *
 * @typedef {object} InteractionPolicyInput
 * @property {"select" | "move" | "resize" | "external"} action the proposed interaction; `select` and `external` carry no existing event
 * @property {import("./core/model.js").NormalizedEvent | null} event the acted-on event, or null for select/external
 * @property {InteractionPolicyTarget} target the proposed placement
 * @property {import("./core/overlaps.js").RangeContext} context canonical range context of the proposed range
 * @property {Temporal.ZonedDateTime} now the moment the decision is taken
 */

/**
 * Proposed placement for a policy decision. Mirrors the external-drop
 * anchor and adds the full proposed range, so a policy never recomposes
 * `end` or reads the range back out of `context`.
 *
 * @typedef {object} InteractionPolicyTarget
 * @property {unknown} start proposed range start (zoned timed, civil all-day)
 * @property {unknown} end proposed range end (zoned timed, civil all-day)
 * @property {Temporal.PlainDate} date winner civil date
 * @property {Temporal.ZonedDateTime | null} time proposed start as an instant for timed ranges, null for all-day
 * @property {string | null} resourceId proposed resource, or null
 * @property {boolean} allDay true for all-day lane placements
 */

/**
 * Presentation metadata for an external drop (`addExternalDrop`). The core
 * uses it to draw a placement preview with the real duration; business
 * policy (overlaps, working hours, capabilities) stays in `validate`.
 *
 * @typedef {object} ExternalDropMeta
 * @property {Temporal.Duration | { minutes: number } | number} [duration] preview length in the time grid (defaults to `defaultTimedEventDuration`)
 * @property {boolean} [allDay] force the all-day lane as the target
 * @property {string} [title] preview label
 * @property {(target: {
 *   date: Temporal.PlainDate,
 *   time: Temporal.ZonedDateTime | null,
 *   resourceId: string | null,
 *   allDay: boolean,
 * }) => boolean | string | null | undefined} [validate] application policy on the target; a string is the refusal reason
 */

/**
 * Registered external source plus the listeners installed on it. The element
 * is application-owned; registrations survive a reconnect like configuration,
 * while the listeners themselves attach only during a connected calendar
 * session.
 *
 * @typedef {object} ExternalDropEntry
 * @property {unknown} payload
 * @property {ExternalDropMeta} meta
 * @property {boolean} wasDraggable
 * @property {(event: DragEvent) => void} onStart
 * @property {() => void} onEnd
 * @property {(event: PointerEvent) => void} onPointerDown
 * @property {(event: MouseEvent) => void} onClick
 */

const DEFAULTS = {
  view: "week",
  timeZone: "UTC",
  slotMin: "08:00",
  slotMax: "18:00",
  slotLabelInterval: 60,
  pxPerMinute: 1.8,
  snapDuration: Temporal.Duration.from({ minutes: 15 }),
  defaultTimedEventDuration: Temporal.Duration.from({ minutes: 30 }),
};

// Largest delay a `setTimeout` accepts; aging boundaries beyond it simply
// re-arm on the next render instead of overflowing.
const MAX_TIMEOUT_MS = 2147483647;

/**
 * Winner civil date of a proposed range start: civil input stays civil,
 * zoned input projects in `timeZone`.
 *
 * @param {unknown} start
 * @param {string} timeZone
 * @returns {Temporal.PlainDate}
 */
function targetDate(start, timeZone) {
  if (start instanceof Temporal.PlainDate) return start;
  if (typeof start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(start)) {
    return Temporal.PlainDate.from(start);
  }
  return toZonedDateTime(start, timeZone).toPlainDate();
}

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
export const dates = { getMonthWeeks, startOfWeek, toPlainDate, getViewRange, getVisibleDates, stepAnchor };

export class CalendarViewElement extends HTMLElement {
  static observedAttributes = ["view", "date", "lang", "slot-min", "slot-max"];

  /** Pass-through for the shared civil helpers, same reference as the ESM `dates` export. */
  static dates = dates;

  /** @type {Array<import("./core/model.js").NormalizedEvent>} */
  #events = [];
  /** @type {Array<import("./core/model.js").NormalizedResource>} */
  #resources = [];
  /** @type {Array<import("./core/model.js").NormalizedResourceGroup>} */
  #resourceGroups = [];
  /** @type {Array<import("./core/model.js").NormalizedBackground>} */
  #backgrounds = [];
  /**
   * Registered external drop sources (element -> drag helpers + payload/meta).
   *
   * @type {Map<HTMLElement, ExternalDropEntry>}
   */
  #externalDrops = new Map();
  /** The external drag in flight, read by the rendered grid to draw the preview. @type {{ payload: unknown, meta: ExternalDropMeta } | null} */
  #dragExternal = null;
  /** @type {import("./render/time-grid.js").ExternalDropTarget | null} */
  #externalDropTarget = null;
  /** @type {(() => void) | null} */
  #cancelExternalPointer = null;
  /** @type {HTMLElement | null} */
  #externalPointerSource = null;
  #suppressExternalClick = false;
  /**
   * Application-proposed range painted as a read-only overlay (server slot
   * proposals, armed placement targets). Render state, re-painted on every
   * render until replaced or cleared; paints only where the current view
   * can represent it.
   *
   * @type {{ start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime, resourceId: string | null, reason: string | null } | null}
   */
  #preview = null;
  /** @type {CalendarConfig} */
  #config = {};
  /** @type {{ controller: AbortController, scope: SourceScope } | null} */
  #sourceRequest = null;
  #refetchOnReconnect = false;
  #dateIsImplicit = false;
  /** @type {(() => void) | null} */
  #stopHeaderObservation = null;
  /** Raw `date` attribute value already reported as invalid; warns once each. @type {string | null} */
  #warnedDate = null;
  /** View name already reported as unknown; warns once each. @type {string | null} */
  #warnedView = null;
  #renderQueued = false;
  #replaceRender = false;
  /** @type {ReturnType<typeof renderMonthGrid>["update"] | null} */
  #updateMonth = null;
  /** @type {ReturnType<typeof renderTimeGrid>["update"] | null} */
  #updateTimeGrid = null;
  /** @type {ReturnType<typeof renderTimeGrid>["dispose"] | null} */
  #disposeTimeGrid = null;
  #interactionRevision = 0;
  /**
   * Post-render callbacks, drained once the pending render inserted its
   * subtree. `cancel` runs instead of `run` when the queue is dropped, so a
   * caller awaiting the seam settles rather than hanging.
   * @type {Array<{ run: () => void, cancel?: () => void }>}
   */
  #afterRenderQueue = [];
  /** Latest pending live-region message; last write wins. @type {string | null} */
  #pendingAnnounce = null;
  /**
   * Scroll target requested before the scroller existed (e.g. during page
   * init). Last write wins; applied once on the render seam, then cleared.
   * @type {number | null}
   */
  #pendingScrollTop = null;
  /** Single cancellable announce frame for a11y timing. @type {number | null} */
  #announceFrame = null;
  /** One-shot aging timer to the next visible event boundary. @type {number | null} */
  #agingTimer = null;
  /** @type {(() => void) | null} */
  #stopNowIndicator = null;
  /**
   * Single timer clearing the reveal highlight. The highlight itself lives
   * on the rendered node, so a re-render removes it for free; the timer only
   * handles the quiet case where nothing else re-renders within the delay.
   *
   * @type {number | null}
   */
  #revealTimer = null;

  connectedCallback() {
    this.classList.add("calendar-view");
    for (const [element, entry] of this.#externalDrops) this.#attachExternalDrop(element, entry);
    if (!this.hasAttribute("date")) this.#reflectImplicitDate();
    this.#queueRender();
    // A disconnect that aborted an in-flight load leaves `#refetchOnReconnect`
    // armed; restart it so moving the element (layout reorder, framework
    // reparenting) never silently drops the data it was loading.
    if (this.#refetchOnReconnect) {
      this.#refetchOnReconnect = false;
      void this.refetchEvents();
    }
  }

  disconnectedCallback() {
    this.#updateMonth = null;
    this.#updateTimeGrid = null;
    this.#disposeTimeGrid?.();
    this.#disposeTimeGrid = null;
    this.#stopHeaderObservation?.();
    this.#stopHeaderObservation = null;
    this.#stopNowIndicator?.();
    this.#stopNowIndicator = null;
    this.#cancelExternalPointer?.();
    this.#clearExternalDrag();
    this.#externalDropTarget = null;
    for (const [element, entry] of this.#externalDrops) this.#detachExternalDrop(element, entry);
    if (this.#sourceRequest) this.#refetchOnReconnect = true;
    this.#cancelSourceRequest();
    // No work survives a disconnect: drop queued post-render callbacks and
    // cancel the single pending announce frame, if any. Dropping is not
    // silent - a queued callback an awaiting caller depends on gets its
    // cancel path, so `reveal()` settles instead of hanging forever.
    const dropped = this.#afterRenderQueue;
    this.#afterRenderQueue = [];
    for (const entry of dropped) entry.cancel?.();
    this.#pendingAnnounce = null;
    this.#pendingScrollTop = null;
    if (this.#announceFrame !== null) {
      cancelAnimationFrame(this.#announceFrame);
      this.#announceFrame = null;
    }
    if (this.#agingTimer !== null) {
      clearTimeout(this.#agingTimer);
      this.#agingTimer = null;
    }
    if (this.#revealTimer !== null) {
      clearTimeout(this.#revealTimer);
      this.#revealTimer = null;
    }
  }

  /** @param {string} name */
  attributeChangedCallback(name) {
    // Removing `date` ends the explicit pin, so a later zone change must be
    // allowed to reflect the implicit anchor again.
    if (name === "date") this.#dateIsImplicit = !this.hasAttribute("date");
    if (this.isConnected) this.#queueRender();
    if ((name === "date" || name === "view") && this.#sourceRequest) {
      // Navigation methods replace the request in the same call. A direct
      // attribute write only invalidates it, without starting a new load.
      queueMicrotask(() => this.#invalidateSourceScope());
    }
  }

  /**
   * @param {Partial<CalendarConfig>} [options]
   * @returns {this}
   */
  configure(options = {}) {
    // Validate before merging: a rejected payload leaves the running
    // configuration (and its pending source scope) completely untouched.
    validateConfigOptions(options);
    const nextConfig = { ...this.#config, ...options };
    if (
      nextConfig.source != null &&
      (nextConfig.eventSource != null || nextConfig.backgroundSource != null)
    ) {
      throw new TypeError("configure: source cannot be combined with eventSource or backgroundSource");
    }
    const previousZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    this.#config = nextConfig;
    if (this.#dateIsImplicit && previousZone !== (this.#config.timeZone ?? DEFAULTS.timeZone)) {
      this.#reflectImplicitDate();
    }
    this.#invalidateSourceScope();
    this.#queueRender();
    return this;
  }

  get view() {
    return this.getAttribute("view") || DEFAULTS.view;
  }

  /** @param {string} value */
  set view(value) {
    this.setView(value);
  }

  #reflectImplicitDate() {
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    const date = Temporal.Now.plainDateISO(timeZone);
    this.setAttribute("date", date.toString());
    // Setting the attribute invoked attributeChangedCallback synchronously.
    this.#dateIsImplicit = true;
  }

  /**
   * Anchor date as a `Temporal.PlainDate`. A malformed `date` attribute falls
   * back to today in the configured zone and warns once instead of throwing
   * inside the render frame and leaving a stale tree behind.
   *
   * @returns {Temporal.PlainDate}
   */
  get date() {
    const raw = this.getAttribute("date");
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    if (raw === null) return Temporal.Now.plainDateISO(timeZone);
    try {
      return toPlainDate(raw);
    } catch {
      const fallback = Temporal.Now.plainDateISO(timeZone);
      if (this.#warnedDate !== raw) {
        this.#warnedDate = raw;
        console.warn(`calendar-view: invalid date attribute "${raw}", using ${fallback}`);
      }
      return fallback;
    }
  }

  /** @param {Temporal.PlainDate | string} value */
  set date(value) {
    // Validate synchronously and hand the parsed date over: `gotoDate` is
    // async, so delegating blindly would turn a mistyped assignment into
    // an unhandled rejection instead of the throw a property set should
    // produce. Passing the `PlainDate` itself avoids parsing twice.
    void this.gotoDate(toPlainDate(value));
  }

  get events() {
    return [...this.#events];
  }

  /** @param {import("./core/model.js").EventInput[] | null | undefined} value */
  set events(value) {
    // `null`/`undefined` remain the explicit direct-setter clear; the data
    // publication path itself treats a present null as invalid input.
    this.#publishData({ events: value ?? [] });
  }

  get resources() {
    return [...this.#resources];
  }

  /** @param {import("./core/model.js").ResourceInput[] | null | undefined} value */
  set resources(value) {
    this.#publishData({ resources: value ?? [] });
  }

  get resourceGroups() {
    return [...this.#resourceGroups];
  }

  /** @param {import("./core/model.js").ResourceGroupInput[] | null | undefined} value */
  set resourceGroups(value) {
    this.#resourceGroups = normalizeCollection(value ?? [], normalizeResourceGroup, "Resource group", {
      firstWins: true,
    });
    this.#queueRender();
  }

  get backgrounds() {
    return [...this.#backgrounds];
  }

  /** @param {import("./core/model.js").BackgroundInput[] | null | undefined} value */
  set backgrounds(value) {
    this.#publishData({ backgrounds: value ?? [] });
  }

  /**
   * Atomically replace the collections present in `data`. Every present
   * collection is normalized before any state is published: an invalid payload
   * throws and leaves events, backgrounds and resources untouched. Absent
   * properties are not concerned by the publication.
   *
   * @param {CalendarData} data
   * @returns {this}
   */
  setData(data) {
    this.#publishData(data, { invalidateResources: true });
    return this;
  }

  /**
   * Normalize then publish a partial data snapshot as one write.
   *
   * @param {CalendarData} data
   * @param {{ invalidateResources?: boolean }} [options]
   * @returns {void}
   */
  #publishData(data, { invalidateResources = true } = {}) {
    if (data == null || typeof data !== "object" || Array.isArray(data)) {
      throw new TypeError("Calendar data must be an object");
    }
    const record = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (data));
    const has = (/** @type {string} */ name) => Object.hasOwn(record, name);
    const nextEvents = has("events") ? normalizeCollection(record.events, normalizeEvent, "Event") : null;
    const nextBackgrounds = has("backgrounds")
      ? normalizeCollection(record.backgrounds, normalizeBackground, "Background")
      : null;
    const nextResources = has("resources")
      ? normalizeCollection(record.resources, normalizeResource, "Resource")
      : null;
    if (!nextEvents && !nextBackgrounds && !nextResources) return;
    if (nextEvents) this.#events = nextEvents;
    if (nextBackgrounds) this.#backgrounds = nextBackgrounds;
    if (nextResources) {
      this.#resources = nextResources;
      if (invalidateResources) this.#invalidateSourceScope();
    }
    this.#queueRender();
  }

  /**
   * @param {string} view
   * @returns {void}
   */
  setView(view) {
    const oldView = this.view;
    if (oldView === view) return;
    this.setAttribute("view", view);
    emitCalendarEvent(this, "calendar:viewchange", { oldView, view });
    this.#announce(`${view}, ${this.date}`);
    void this.refetchEvents();
  }

  /**
   * Moves the anchor date, then returns the source reload it triggered, so
   * callers that must act on the loaded state (like `reveal()`) can await a
   * single load instead of firing a second one. Ignoring the return keeps
   * the previous fire-and-forget behavior.
   *
   * @param {Temporal.PlainDate | string} value
   * @returns {Promise<void>}
   */
  async gotoDate(value) {
    const next = toPlainDate(value).toString();
    const previous = this.getAttribute("date");
    this.#dateIsImplicit = false;
    if (previous === next) return;
    this.setAttribute("date", next);
    emitCalendarEvent(this, "calendar:datechange", { date: toPlainDate(next) });
    this.#announce(`${this.view}, ${next}`);
    return this.refetchEvents();
  }

  getVisibleRange() {
    return getViewRange(this.date, this.view, this.#dateOptions());
  }

  /**
   * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
   */
  prev() {
    return this.gotoDate(stepAnchor(this.date, this.view, -1, this.#dateOptions()));
  }

  /**
   * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
   */
  next() {
    return this.gotoDate(stepAnchor(this.date, this.view, 1, this.#dateOptions()));
  }

  /**
   * @returns {Promise<void>} the source reload `gotoDate` triggered, like `gotoDate`
   */
  today() {
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    return this.gotoDate(Temporal.Now.plainDateISO(timeZone));
  }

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
  scrollToTime(value) {
    const options = this.#options();
    const startMinutes = minutesFromMidnight(options.slotMin);
    const top = Math.max(0, (minutesFromMidnight(value) - startMinutes) * options.pxPerMinute);
    const scroller = this.querySelector(".cv-scroller");
    if (!scroller) {
      if (this.#pendingScrollTop === null) {
        this.#afterRender(
          () => {
            const target = this.#pendingScrollTop;
            this.#pendingScrollTop = null;
            if (target === null || !this.isConnected) return;
            const pending = this.querySelector(".cv-scroller");
            if (pending) pending.scrollTop = target;
          },
          () => {
            this.#pendingScrollTop = null;
          },
        );
      }
      this.#pendingScrollTop = top;
      return top;
    }
    scroller.scrollTop = top;
    return top;
  }

  /**
   * @param {string | number} id
   * @returns {import("./core/model.js").NormalizedEvent | null}
   */
  getEventById(id) {
    return this.#events.find((event) => event.id === String(id)) ?? null;
  }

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
  previewRange(range) {
    // Timed-only: `false` rejects civil input at runtime, the cast tells
    // the type checker what the flag already guarantees.
    const start = /** @type {Temporal.ZonedDateTime} */ (normalizeRangeBound(range?.start, false));
    const end = /** @type {Temporal.ZonedDateTime} */ (normalizeRangeBound(range?.end, false));
    if (Temporal.ZonedDateTime.compare(start, end) >= 0) {
      throw new TypeError("previewRange() requires a non-empty timed range");
    }
    const resourceId = range?.resourceId ?? null;
    const reason = range?.reason ?? null;
    this.#preview = {
      start,
      end,
      resourceId: resourceId === null ? null : String(resourceId),
      reason: reason === null ? null : String(reason),
    };
    this.#queueRender();
  }

  /**
   * Removes the range overlay set by `previewRange()`. No render when there
   * is nothing to clear.
   *
   * @returns {void}
   */
  clearPreview() {
    if (!this.#preview) return;
    this.#preview = null;
    this.#queueRender();
  }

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
  revealEvent(id, options = {}) {
    const key = String(id);
    if (this.#revealNode(key, options)) return true;
    // A render may still be pending after a mutation just applied: retry
    // once on the render seam instead of reporting a settled miss.
    const event = this.getEventById(key);
    if (!event || !this.isConnected) return false;
    if (!this.#isDateRendered(targetDate(event.start, this.#config.timeZone ?? DEFAULTS.timeZone))) {
      return false;
    }
    this.#afterRender(() => {
      this.#revealNode(key, options);
    });
    return true;
  }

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
  async reveal(input) {
    const eventId = input?.eventId;
    if (eventId === undefined || eventId === null || String(eventId) === "") {
      throw new TypeError("reveal() requires an eventId; range-only navigation is gotoDate().");
    }
    const anchorInput = input?.date ?? input?.start;
    if (anchorInput === undefined || anchorInput === null) {
      throw new TypeError("reveal() requires a date or start anchor.");
    }
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    // One projection for every anchor shape: `targetDate()` keeps a civil
    // `YYYY-MM-DD` civil and projects everything else into the calendar's
    // zone. A zoned *string* used to skip it and land on its own wall date,
    // so `…T23:30-04:00[America/New_York]` navigated to the day before the
    // one the event starts on in Brussels.
    const requested = targetDate(anchorInput, timeZone).toString();
    const key = String(eventId);
    const options = { focus: input?.focus ?? false, highlight: input?.highlight ?? true };
    // Fast path: already on the date with the event in state.
    if (this.date.toString() === requested && this.getEventById(key) && this.#revealNode(key, options)) {
      return true;
    }
    if (!this.isConnected) return false;
    if (this.date.toString() !== requested) {
      // Awaited as the single load `gotoDate` triggered; a concurrent
      // navigation winning meanwhile is detected by the anchor check below.
      await this.gotoDate(requested);
    } else if (!this.getEventById(key)) {
      await this.refetchEvents();
    }
    if (!this.isConnected || this.date.toString() !== requested) return false;
    if (this.#revealNode(key, options)) return true;
    // The load queued its render but the DOM is still stale: settle on the
    // post-render state, after the announce-triggered render flushed. Same
    // scheduled-not-guaranteed contract as `revealEvent()`: visuals apply
    // only when the view renders a node, a month event behind `+n more`
    // stays hidden without flipping the boolean.
    // Both hops carry a cancel path: a disconnect drops the post-render
    // queue, and a caller awaiting this promise has to settle rather than
    // wait for a render that will never come.
    return new Promise((resolve) => {
      const cancel = () => resolve(false);
      this.#afterRender(() => {
        const zone = this.#config.timeZone ?? DEFAULTS.timeZone;
        const event = this.getEventById(key);
        if (!this.isConnected || this.date.toString() !== requested || !event) {
          resolve(false);
          return;
        }
        this.#announce(describeEvent(event, zone, this.#options().labels.untitledEvent));
        this.#afterRender(() => {
          if (!this.isConnected || this.date.toString() !== requested) {
            resolve(false);
            return;
          }
          const fresh = this.querySelector(`[data-event-id="${CSS.escape(key)}"]`);
          if (fresh instanceof HTMLElement) this.#applyRevealVisuals(event, fresh, options);
          resolve(true);
        }, cancel);
      }, cancel);
    });
  }

  /**
   * Synchronous node reveal against the current DOM. Checks that a node
   * exists now, announces through the render seam (last message wins, so a
   * `gotoDate` announcement is superseded), and applies the visuals once
   * the pending render has flushed — the announcement itself queues a
   * render that would otherwise replace a synchronously highlighted node.
   * Returns whether a reveal was queued.
   *
   * @param {string} id
   * @param {{ focus?: boolean, highlight?: boolean }} [options]
   * @returns {boolean}
   */
  #revealNode(id, options = {}) {
    if (!this.isConnected) return false;
    const event = this.getEventById(id);
    if (!event) return false;
    const node = this.querySelector(`[data-event-id="${CSS.escape(id)}"]`);
    if (!(node instanceof HTMLElement)) return false;
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    this.#announce(describeEvent(event, timeZone, this.#options().labels.untitledEvent));
    this.#afterRender(() => {
      if (!this.isConnected) return;
      const fresh = this.querySelector(`[data-event-id="${CSS.escape(id)}"]`);
      if (!(fresh instanceof HTMLElement)) return;
      this.#applyRevealVisuals(event, fresh, options);
    });
    return true;
  }

  /**
   * Post-render reveal visuals against a freshly inserted node: precise
   * `scrollToTime` first in time grids, `scrollIntoView` in every view
   * (notably the horizontal axis of resource views), then the temporary
   * highlight and the optional focus.
   *
   * @param {import("./core/model.js").NormalizedEvent} event
   * @param {HTMLElement} node
   * @param {{ focus?: boolean, highlight?: boolean }} [options]
   * @returns {void}
   */
  #applyRevealVisuals(event, node, options = {}) {
    const { focus = false, highlight = true } = options;
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    if (this.view !== "month" && this.view !== "list" && event.allDay !== true) {
      this.scrollToTime(toZonedDateTime(event.start, timeZone).toPlainTime());
    }
    node.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (highlight) {
      if (this.#revealTimer !== null) {
        clearTimeout(this.#revealTimer);
        this.#revealTimer = null;
      }
      node.classList.add("cv-reveal");
      node.dataset.revealed = "true";
      this.#revealTimer = window.setTimeout(() => {
        this.#revealTimer = null;
        // A re-render replaces the node first; only touch it when it is
        // still the connected one this reveal highlighted.
        if (!node.isConnected) return;
        node.classList.remove("cv-reveal");
        delete node.dataset.revealed;
      }, 2000);
    }
    if (focus) node.focus({ preventScroll: true });
  }

  /**
   * Whether a civil date is part of what the current view renders (month
   * spill weeks included, hidden days excluded).
   *
   * @param {Temporal.PlainDate} date
   * @returns {boolean}
   */
  #isDateRendered(date) {
    const wanted = date.toString();
    return getVisibleDates(this.date, this.view, this.#dateOptions()).some(
      (rendered) => rendered.toString() === wanted,
    );
  }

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
  getEventOverlaps(range, options = {}) {
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    return queryOverlaps({
      events: this.#events,
      backgrounds: this.#backgrounds,
      range,
      timeZone,
      resourceIds: options.resourceIds ?? [],
      includeBackgrounds: options.includeBackgrounds ?? false,
      filter: options.filter,
    });
  }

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
  getRangeContext(range) {
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    return queryRangeContext({
      events: this.#events,
      backgrounds: this.#backgrounds,
      range,
      timeZone,
      resourceId: range?.resourceId ?? null,
    });
  }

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
  checkInteraction({ action, event, start, end, resourceId, allDay = false }) {
    const timeZone = this.#config.timeZone ?? DEFAULTS.timeZone;
    const policy = this.#config.interactionPolicy;
    if (typeof policy !== "function") return { ok: true, reason: null };
    const context = this.getRangeContext({ start, end, resourceId });
    // Civil starts (`PlainDate` / `YYYY-MM-DD`) have no instant of their own:
    // project them through the same midnight rule `getRangeContext` uses,
    // instead of letting `toZonedDateTime` reject a range the context just
    // accepted.
    const isCivilStart =
      start instanceof Temporal.PlainDate || (typeof start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(start));
    const target = {
      start,
      end,
      date: targetDate(start, timeZone),
      time: allDay
        ? null
        : isCivilStart
          ? instantRangeOf(start, end, timeZone).start
          : toZonedDateTime(start, timeZone),
      resourceId: resourceId ?? null,
      allDay,
    };
    const now = Temporal.Now.zonedDateTimeISO(timeZone);
    return normalizePolicyDecision(policy({ action, event, target, context, now }));
  }

  /**
   * Optimistic mutation path shared by pointer interactions and programmatic
   * commands. Applies `current` immediately, dispatches a cancelable event
   * carrying an idempotent `revert()`, and reverts automatically when the
   * dispatch is prevented synchronously.
   *
   * @param {object} input
   * @param {import("./core/model.js").NormalizedEvent} input.event
   * @param {{ start: unknown, end: unknown, resourceId: string | null }} input.previous
   * @param {{ start: unknown, end: unknown, resourceId: string | number | null }} input.current
   * @param {string} input.name
   * @param {Event | null} input.nativeEvent
   * @returns {import("./core/model.js").NormalizedEvent | null} the optimistic event, or null when rejected immediately
   */
  #commitEventMutation({ event, previous, current, name, nativeEvent }) {
    const id = event.id;
    const before = this.getEventById(id);
    if (!before) return null;
    // Optimistic commits keep the canonical boundary types: a committed
    // `current.start` string re-enters the same strict normalization as a
    // source payload, so `calendar.events` never mixes raw input and state.
    const allDay = before.allDay === true;
    const optimistic = {
      start: normalizeRangeBound(current.start, allDay),
      end: normalizeRangeBound(current.end, allDay),
      resourceId: current.resourceId == null ? null : String(current.resourceId),
    };
    // An inverted placement is refused like any other invalid mutation: the
    // caller gets `null` and no optimistic state is published. All-day
    // ranges must also cover at least one civil day.
    if (isInvertedRange(optimistic.start, optimistic.end)) return null;
    if (allDay && isInvalidCivilRange(optimistic.start, optimistic.end)) return null;
    if (
      nativeEvent &&
      !this.checkInteraction({
        action: name === "calendar:eventmove" ? "move" : "resize",
        event: before,
        ...optimistic,
        allDay,
      }).ok
    )
      return null;
    const restored = { start: before.start, end: before.end, resourceId: before.resourceId ?? null };
    /**
     * @param {{ start: unknown, end: unknown, resourceId: string | null }} state
     * @returns {import("./core/model.js").NormalizedEvent | null}
     */
    const apply = (state) => {
      /** @type {import("./core/model.js").NormalizedEvent | null} */
      let written = null;
      this.#events = this.#events.map((item) => {
        if (item.id !== id) return item;
        written = { ...item, ...state };
        return written;
      });
      this.#queueRender();
      return written;
    };
    const committed = apply(optimistic);
    let reverted = false;
    // `revert()` may run long after the dispatch, once an application has
    // decided asynchronously. Canonical event objects are immutable by
    // contract: every write creates a fresh object, including a revert. The
    // undo therefore only fires while the exact object it committed is still
    // live. Identity covers deletion, replacement, reordering, newer writes
    // and the ABA sequence A → B → C → B without a separate ticket system.
    const revert = () => {
      if (reverted) return;
      reverted = true;
      const live = this.getEventById(id);
      if (!live || live !== committed) return;
      apply(restored);
    };
    // For move/resize the optimistic mutation is already applied, so the
    // mutated event may appear in `context.events.overlapping`.
    const accepted = emitCalendarEvent(
      this,
      name,
      {
        event: this.getEventById(id),
        previous,
        current,
        context: this.getRangeContext(optimistic),
        nativeEvent,
        revert,
      },
      { cancelable: true },
    );
    if (!accepted) revert();
    return reverted ? null : this.getEventById(id);
  }

  /**
   * @param {object} input
   * @param {import("./core/model.js").NormalizedEvent} input.event
   * @param {{ start: unknown, end: unknown, resourceId: string | null }} input.previous
   * @param {{ start: unknown, end: unknown, resourceId: string | number | null }} input.current
   * @param {Event | null} [input.nativeEvent]
   * @returns {import("./core/model.js").NormalizedEvent | null}
   */
  #commitEventMove({ event, previous, current, nativeEvent = null }) {
    return this.#commitEventMutation({ event, previous, current, name: "calendar:eventmove", nativeEvent });
  }

  /**
   * @param {object} input
   * @param {import("./core/model.js").NormalizedEvent} input.event
   * @param {{ start: unknown, end: unknown, resourceId: string | null }} input.previous
   * @param {{ start: unknown, end: unknown, resourceId: string | number | null }} input.current
   * @param {Event | null} [input.nativeEvent]
   * @returns {import("./core/model.js").NormalizedEvent | null}
   */
  #commitEventResize({ event, previous, current, nativeEvent = null }) {
    return this.#commitEventMutation({ event, previous, current, name: "calendar:eventresize", nativeEvent });
  }

  /**
   * Non-pointer equivalent of dragging an event. Runs the same optimistic
   * commit as the pointer path, so keyboard and application commands share
   * one contract.
   *
   * @param {string | number} id
   * @param {{ start?: unknown, end?: unknown, resourceId?: string | number | null }} current
   * @returns {import("./core/model.js").NormalizedEvent | null}
   */
  moveEvent(id, current) {
    const event = this.getEventById(id);
    if (!event || !isMovable(event, this.#config.editable)) return null;
    return this.#commitEventMove({
      event,
      previous: { start: event.start, end: event.end, resourceId: event.resourceId ?? null },
      current: {
        start: current.start ?? event.start,
        end: current.end ?? event.end,
        // An explicit `resourceId: null` detaches the event; an omitted key
        // keeps its current resource. `??` would collapse the two, making
        // resource removal impossible through the API.
        resourceId: "resourceId" in current ? (current.resourceId ?? null) : (event.resourceId ?? null),
      },
    });
  }

  /**
   * Non-pointer equivalent of resizing an event. Runs the same optimistic
   * commit as the pointer path.
   *
   * @param {string | number} id
   * @param {{ start?: unknown, end?: unknown }} current
   * @returns {import("./core/model.js").NormalizedEvent | null}
   */
  resizeEvent(id, current) {
    const event = this.getEventById(id);
    if (!event || !isResizable(event, this.#config.editable)) return null;
    return this.#commitEventResize({
      event,
      previous: { start: event.start, end: event.end, resourceId: event.resourceId ?? null },
      current: {
        start: current.start ?? event.start,
        end: current.end ?? event.end,
        resourceId: event.resourceId ?? null,
      },
    });
  }

  /**
   * @param {import("./core/model.js").EventInput} event
   * @returns {import("./core/model.js").NormalizedEvent}
   */
  addEvent(event) {
    const normalized = normalizeEvent(event);
    if (this.#events.some((item) => item.id === normalized.id)) {
      throw new TypeError(`Duplicate Event id "${normalized.id}"`);
    }
    this.#events = [...this.#events, normalized];
    this.#queueRender();
    return normalized;
  }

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
  updateEvent(event) {
    const id = String(event?.id ?? "");
    const index = this.#events.findIndex((item) => item.id === id);
    if (index < 0) return this.addEvent(event);
    const current = this.#events[index];
    // Presence, not value: an explicit `allDay: undefined`/`null` clears to
    // timed (normalization defaults to `false`), while an absent key keeps the
    // stored state. `start`/`end` fall back when absent or `undefined`, since a
    // cleared boundary has no meaningful normalization.
    const allDay = "allDay" in event ? event.allDay === true : current.allDay === true;
    const normalized = normalizeEvent({
      ...event,
      id,
      allDay,
      start: event.start === undefined ? current.start : event.start,
      end: event.end === undefined ? current.end : event.end,
    });
    // Overlay only the keys the caller actually provided, so `classNames`,
    // `extendedProps` and opaque application metadata survive a partial echo
    // instead of being reset to their normalization defaults.
    const merged = /** @type {Record<string, unknown>} */ ({ ...current });
    const source = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (normalized));
    for (const key of Object.keys(event)) merged[key] = source[key];
    merged.id = id;
    const next = /** @type {import("./core/model.js").NormalizedEvent} */ (merged);
    this.#events = this.#events.map((item, i) => (i === index ? next : item));
    this.#queueRender("events-updated");
    return next;
  }

  /**
   * @param {string | number} id
   * @returns {boolean}
   */
  removeEvent(id) {
    const key = String(id);
    const next = this.#events.filter((event) => event.id !== key);
    if (next.length === this.#events.length) return false;
    this.#events = next;
    this.#queueRender();
    return true;
  }

  /**
   * Attach the calendar-owned listeners for one registered external source.
   *
   * @param {HTMLElement} element
   * @param {ExternalDropEntry} entry
   * @returns {void}
   */
  #attachExternalDrop(element, entry) {
    element.draggable = true;
    element.addEventListener("dragstart", entry.onStart);
    element.addEventListener("dragend", entry.onEnd);
    element.addEventListener("pointerdown", entry.onPointerDown);
    element.addEventListener("click", entry.onClick, true);
  }

  /**
   * Detach the listeners owned by the calendar session and restore the
   * application-owned draggable state captured at registration.
   *
   * @param {HTMLElement} element
   * @param {ExternalDropEntry} entry
   * @returns {void}
   */
  #detachExternalDrop(element, entry) {
    element.removeEventListener("dragstart", entry.onStart);
    element.removeEventListener("dragend", entry.onEnd);
    element.removeEventListener("pointerdown", entry.onPointerDown);
    element.removeEventListener("click", entry.onClick, true);
    element.draggable = entry.wasDraggable;
  }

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
  addExternalDrop(element, payload, meta = {}) {
    if (this.#externalDrops.has(element)) return this;
    const session = { payload, meta };
    const wasDraggable = element.draggable;
    /** @param {DragEvent} event @returns {void} */
    const onStart = (event) => {
      if (this.#cancelExternalPointer) {
        event.preventDefault();
        return;
      }
      this.#clearExternalDrag();
      this.#dragExternal = session;
      // Informative only: `dataTransfer` cannot carry the opaque payload
      // once it leaves the page, the in-memory `#dragExternal` does.
      event.dataTransfer?.setData("text/plain", String(payload ?? ""));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
    };
    const onEnd = () => {
      this.#clearExternalDrag();
    };
    /** @param {PointerEvent} event */
    const onPointerDown = (event) => this.#startExternalPointer(element, session, event);
    /** @param {MouseEvent} event */
    const onClick = (event) => {
      if (!this.#suppressExternalClick || event.detail === 0) return;
      this.#suppressExternalClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const entry = { ...session, wasDraggable, onStart, onEnd, onPointerDown, onClick };
    this.#externalDrops.set(element, entry);
    if (this.isConnected) this.#attachExternalDrop(element, entry);
    return this;
  }

  /**
   * @param {HTMLElement} element
   * @returns {boolean} true when a source was removed
   */
  removeExternalDrop(element) {
    const entry = this.#externalDrops.get(element);
    if (!entry) return false;
    this.#detachExternalDrop(element, entry);
    this.#externalDrops.delete(element);
    if (this.#externalPointerSource === element) this.#cancelExternalPointer?.();
    if (this.#dragExternal?.payload === entry.payload) {
      this.#cancelExternalPointer?.();
      this.#clearExternalDrag();
    }
    return true;
  }

  #clearExternalDrag() {
    this.#dragExternal = null;
    this.#externalDropTarget?.clear();
    for (const node of this.querySelectorAll(".cv-external-ghost")) node.remove();
  }

  /**
   * Mouse placement uses captured pointer coordinates instead of the browser's
   * throttled native dragover stream. Touch and keyboard keep their application
   * placement controls; a click without crossing the threshold remains a click.
   * @param {HTMLElement} element
   * @param {{ payload: unknown, meta: ExternalDropMeta }} entry
   * @param {PointerEvent} down
   */
  #startExternalPointer(element, entry, down) {
    if (down.button !== 0 || down.pointerType !== "mouse" || !down.isPrimary || !this.isConnected) return;
    this.#cancelExternalPointer?.();
    this.#suppressExternalClick = false;
    let active = false;
    let x = down.clientX;
    let y = down.clientY;
    let frame = 0;
    const cleanup = () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", cancel);
      element.removeEventListener("lostpointercapture", cancel);
      element.ownerDocument.removeEventListener("keydown", key, true);
      this.#cancelExternalPointer = null;
      this.#externalPointerSource = null;
      if (element.hasPointerCapture(down.pointerId)) element.releasePointerCapture(down.pointerId);
      this.#clearExternalDrag();
    };
    const cancel = () => {
      this.#suppressExternalClick = active;
      cleanup();
    };
    const tick = () => {
      if (!this.isConnected || !element.isConnected || !this.#externalDrops.has(element)) {
        cancel();
        return;
      }
      this.#externalDropTarget?.move(x, y);
      if (this.#cancelExternalPointer === cancel) frame = requestAnimationFrame(tick);
    };
    /** @param {PointerEvent} event */
    const move = (event) => {
      if (event.pointerId !== down.pointerId) return;
      x = event.clientX;
      y = event.clientY;
      if (!active && Math.hypot(x - down.clientX, y - down.clientY) >= 4) {
        active = true;
        this.#dragExternal = entry;
        frame = requestAnimationFrame(tick);
      }
      if (active) event.preventDefault();
    };
    /** @param {PointerEvent} event */
    const up = (event) => {
      if (event.pointerId !== down.pointerId) return;
      this.#suppressExternalClick = active;
      try {
        if (active) this.#externalDropTarget?.drop(event);
      } finally {
        cleanup();
      }
    };
    /** @param {KeyboardEvent} event */
    const key = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    try {
      element.setPointerCapture(down.pointerId);
    } catch {
      return;
    }
    this.#cancelExternalPointer = cancel;
    this.#externalPointerSource = element;
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", cancel);
    element.addEventListener("lostpointercapture", cancel);
    element.ownerDocument.addEventListener("keydown", key, true);
  }

  /** @returns {SourceScope} */
  #sourceScope() {
    return {
      ...this.getVisibleRange(),
      // Solo views can have selected resources too. An empty list means no filter.
      resourceIds: this.#resources.map((resource) => resource.id),
      timeZone: this.#config.timeZone ?? DEFAULTS.timeZone,
      source: this.#config.source,
      eventSource: this.#config.eventSource,
      backgroundSource: this.#config.backgroundSource,
    };
  }

  #invalidateSourceScope() {
    if (this.#sourceRequest && !sameSourceScope(this.#sourceRequest.scope, this.#sourceScope())) {
      this.#cancelSourceRequest();
    }
  }

  #cancelSourceRequest() {
    const request = this.#sourceRequest;
    this.#sourceRequest = null;
    this.removeAttribute("aria-busy");
    request?.controller.abort();
    if (request && !this.#sourceRequest) this.#announceLoading(false);
  }

  async refetchEvents() {
    const { source, eventSource, backgroundSource } = this.#config;
    if (!source && !eventSource && !backgroundSource) {
      this.#cancelSourceRequest();
      return;
    }
    const scope = this.#sourceScope();
    const { start, end, resourceIds } = scope;

    const previous = this.#sourceRequest;
    const controller = new AbortController();
    const request = { controller, scope };
    this.#sourceRequest = request;
    previous?.controller.abort();
    if (this.#sourceRequest !== request) return;
    const context = { start, end, resourceIds: [...resourceIds], signal: controller.signal, calendar: this };

    this.setAttribute("aria-busy", "true");
    this.#announceLoading(true);
    if (this.#sourceRequest !== request) return;

    // A source can ignore its signal. Settle the caller on abort and keep
    // observing the source promises so any later rejection is handled.
    let cancel = () => {};
    const canceledToken = Symbol("source request canceled");
    /** @type {Promise<symbol>} */
    const canceled = new Promise((resolve) => {
      cancel = () => resolve(canceledToken);
    });
    controller.signal.addEventListener("abort", cancel, { once: true });
    /** @param {CalendarConfig["eventSource"]} sourceFn */
    const loadLegacy = async (sourceFn) => sourceFn?.(context) ?? null;

    try {
      const result = await Promise.race([
        canceled,
        source ? source(context) : Promise.all([loadLegacy(eventSource), loadLegacy(backgroundSource)]),
      ]);
      if (
        result === canceledToken ||
        this.#sourceRequest !== request ||
        !sameSourceScope(scope, this.#sourceScope())
      ) {
        return;
      }

      // Normalize every collection before touching state: a malformed payload
      // leaves the previous events, backgrounds and resources intact, so a
      // rejected refetch never publishes a half-updated calendar. Publishing
      // resources returned by the combined source does not invalidate the very
      // request that produced them; application-owned selection criteria belong
      // in the callback closure and trigger an explicit refetch when they change.
      if (source) {
        this.#publishData(/** @type {CalendarData} */ (result), { invalidateResources: false });
      } else {
        const [events, backgrounds] = /** @type {[unknown, unknown]} */ (result);
        /** @type {CalendarData} */
        const data = {};
        if (eventSource) data.events = /** @type {import("./core/model.js").EventInput[]} */ (events);
        if (backgroundSource) {
          data.backgrounds = /** @type {import("./core/model.js").BackgroundInput[]} */ (backgrounds);
        }
        this.#publishData(data);
      }
    } catch (error) {
      if (this.#sourceRequest !== request || !sameSourceScope(scope, this.#sourceScope())) return;
      emitCalendarEvent(this, "calendar:loaderror", { error });
    } finally {
      controller.signal.removeEventListener("abort", cancel);
      // Only the newest request settles busy state. Explicit cancellation
      // settles it itself when no replacement request is started.
      if (this.#sourceRequest === request) {
        this.#sourceRequest = null;
        this.removeAttribute("aria-busy");
        this.#announceLoading(false);
      }
    }
  }

  /**
   * Observable counterpart of `aria-busy`, so an application can render its
   * own pending state instead of reading an attribute off the element.
   *
   * @param {boolean} loading
   * @returns {void}
   */
  #announceLoading(loading) {
    emitCalendarEvent(this, "calendar:loading", { loading });
  }

  /** @param {RenderReason} [reason] */
  #queueRender(reason = "structure") {
    this.#interactionRevision += 1;
    if (reason !== "events-updated") this.#replaceRender = true;
    if (this.#renderQueued) return;
    this.#renderQueued = true;
    requestAnimationFrame(() => {
      this.#renderQueued = false;
      const replace = this.#replaceRender;
      this.#replaceRender = false;
      // A state change made while detached is covered by the next
      // `connectedCallback`, so no work survives a disconnect.
      if (!this.isConnected) return;
      this.#render(replace);
    });
  }

  /**
   * Post-render lifecycle primitive. Runs `callback` once the
   * pending render has inserted its subtree, before the public
   * `calendar:render` notification. Not a scheduler: no retries, promises or priorities. Callbacks
   * queued from inside a drain run on the next render, and the queue is
   * dropped on `disconnectedCallback`.
   *
   * @param {() => void} callback
   * @param {() => void} [onCancel] run in its place if the queue is dropped
   * @returns {void}
   */
  #afterRender(callback, onCancel) {
    this.#afterRenderQueue.push({ run: callback, cancel: onCancel });
    this.#queueRender();
  }

  /**
   * Polite announcement for view/date changes and keyboard commits. The
   * status node is reused across renders, so the write lands on the
   * `#afterRender` seam with at most one cancellable frame for a11y timing;
   * the last message wins.
   *
   * @param {string} message
   * @returns {void}
   */
  #announce(message) {
    this.#pendingAnnounce = message;
    this.#afterRender(() => {
      if (this.#announceFrame !== null) cancelAnimationFrame(this.#announceFrame);
      this.#announceFrame = requestAnimationFrame(() => {
        this.#announceFrame = null;
        if (!this.isConnected) return;
        const pending = this.#pendingAnnounce;
        this.#pendingAnnounce = null;
        if (pending === null) return;
        const status = this.querySelector(".cv-status");
        if (status) status.textContent = pending;
      });
    });
  }

  /**
   * Refocus an event once the pending render re-inserted the grid. The node
   * exists synchronously after `#render`, so no extra frame is needed.
   *
   * @param {string} id
   * @returns {void}
   */
  #refocusEvent(id) {
    this.#afterRender(() => {
      if (!this.isConnected) return;
      /** @type {HTMLElement | null} */ (this.querySelector(`[data-event-id="${CSS.escape(id)}"]`))?.focus();
    });
  }

  /**
   * Options that drive date derivation. They live together because
   * `getVisibleRange()`, navigation and rendering must all agree on which
   * dates exist. Only an explicit `configure({ locale })` suggests
   * `firstDay`: the `lang` attribute and document language feed formatting
   * alone, so date math never shifts implicitly with the document.
   *
   * @returns {{ firstDay: number | undefined, hiddenDays: number[] | undefined, dayCount: number | undefined, locale: string | undefined }}
   */
  #dateOptions() {
    return {
      firstDay: this.#config.firstDay,
      hiddenDays: this.#config.hiddenDays,
      dayCount: this.#config.dayCount,
      locale: resolveLocale(this.#config.locale),
    };
  }

  /**
   * BCP 47 locale for default formatting and `firstDay` suggestion.
   * Explicit `configure({ locale })` wins, then the `lang` attribute, then
   * the document language; blank means the runtime default.
   *
   * @returns {string | undefined}
   */
  #resolveLocale() {
    const docLang = typeof document === "undefined" ? undefined : document.documentElement?.lang;
    return resolveLocale(this.#config.locale ?? this.getAttribute("lang") ?? docLang);
  }

  #options() {
    const bounds = resolveSlotBounds(
      this.getAttribute("slot-min") ?? "",
      this.getAttribute("slot-max") ?? "",
      DEFAULTS,
    );
    // `configure()` validates at entry; these fallbacks only keep a bad
    // value that somehow reached state from wedging the render loop.
    const positiveOr = (/** @type {unknown} */ value, /** @type {number} */ fallback) =>
      typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
    const monthLimit = this.#config.monthEventLimit ?? 3;
    return {
      timeZone: this.#config.timeZone ?? DEFAULTS.timeZone,
      locale: this.#resolveLocale(),
      labels: resolveLabels(this.#config.labels),
      editable: this.#config.editable,
      slotMin: bounds.slotMin,
      slotMax: bounds.slotMax,
      slotLabelInterval: positiveOr(this.#config.slotLabelInterval, DEFAULTS.slotLabelInterval),
      pxPerMinute: positiveOr(this.#config.pxPerMinute, DEFAULTS.pxPerMinute),
      snapDuration: this.#config.snapDuration ?? DEFAULTS.snapDuration,
      defaultTimedEventDuration: this.#config.defaultTimedEventDuration ?? DEFAULTS.defaultTimedEventDuration,
      monthEventLimit: Number.isInteger(monthLimit) && monthLimit >= 0 ? monthLimit : 3,
      monthEventOrder: this.#config.monthEventOrder,
      allDaySlot: this.#config.allDaySlot ?? true,
    };
  }

  /** @param {boolean} replace */
  #render(replace) {
    if (!isKnownView(this.view) && this.#warnedView !== this.view) {
      this.#warnedView = this.view;
      console.warn(`calendar-view: unknown view "${this.view}", rendering as a rolling range`);
    }
    const options = this.#options();
    const renderer = getViewRenderer(this.view);

    const dateOptions = this.#dateOptions();
    const dates = getVisibleDates(this.date, this.view, dateOptions);
    const resources = isResourceView(this.view) ? this.#resources : [];

    // `now` is whatever this render computes: one instant shared by the now
    // indicator, temporal states and the aging boundary. Never a clock
    // service; interaction decisions take their own `now` when they run.
    const now = Temporal.Now.zonedDateTimeISO(options.timeZone);

    // A rebuilt view can restore focus on the same rendered segment.
    const root = this.getRootNode();
    const focusRoot = root instanceof ShadowRoot ? root : this.ownerDocument;
    const active = focusRoot.activeElement;
    const focusOwner =
      active instanceof Element && this.contains(active) ? active.closest("[data-focus-key]") : null;
    const focusKey = focusOwner instanceof HTMLElement ? (focusOwner.dataset.focusKey ?? null) : null;
    const updateMonth = !replace && renderer === "month" ? this.#updateMonth : null;
    const updateTimeGrid = !replace && renderer === "timeGrid" ? this.#updateTimeGrid : null;
    // A partial render keeps the scroller, sticky headers, now indicator and
    // external placement alive. Only a full rebuild owns their teardown.
    let partial = false;
    if (updateMonth) {
      updateMonth(this.#events, now);
      partial = true;
    } else if (updateTimeGrid) {
      partial = updateTimeGrid(this.#events, now);
    }
    if (!partial) {
      this.#stopHeaderObservation?.();
      this.#stopHeaderObservation = null;
      this.#stopNowIndicator?.();
      this.#stopNowIndicator = null;
      this.#externalDropTarget?.clear();
      this.#externalDropTarget = null;
      this.#disposeTimeGrid?.();
      this.#disposeTimeGrid = null;
      this.#updateTimeGrid = null;
      this.#updateMonth = null;
      const scroll = this.querySelector(".cv-scroller");
      const scrollTop = scroll?.scrollTop ?? 0;
      const scrollLeft = scroll?.scrollLeft ?? 0;
      // The live region outlives the grid so announcements scheduled before a
      // render are never lost when the subtree is replaced.
      const status = this.querySelector(":scope > .cv-status") ?? document.createElement("p");
      status.className = "cv-status";
      status.setAttribute("role", "status");

      this.replaceChildren();
      this.dataset.view = this.view;

      const scroller = document.createElement("div");
      scroller.className = "cv-scroller";
      scroller.setAttribute("role", "region");
      scroller.setAttribute("aria-label", options.labels.calendarRegion);
      if (renderer === "month") {
        const weeks = getMonthWeeks(this.date, dateOptions);
        const month = renderMonthGrid({
          weeks,
          month: this.date.month,
          view: /** @type {import("./render/dom.js").CalendarView} */ (this.view),
          events: this.#events,
          options,
          now,
          eventContent: this.#config.eventContent,
          moreLinkContent: this.#config.moreLinkContent,
          getRangeContext: (range) => this.getRangeContext(range),
          checkInteraction: (/** @type {Parameters<CalendarViewElement["checkInteraction"]>[0]} */ input) =>
            this.checkInteraction(input),
        });
        scroller.append(month.fragment);
        this.#updateMonth = month.update;
      } else if (renderer === "list") {
        scroller.append(
          renderList({
            dates,
            view: /** @type {import("./render/dom.js").CalendarView} */ (this.view),
            events: this.#events,
            backgrounds: listedBackgrounds(this.#backgrounds, this.#config.listBackgrounds),
            options,
            now,
            eventContent: this.#config.eventContent,
            dayHeaderContent: this.#config.dayHeaderContent,
            backgroundContent: this.#config.backgroundContent,
          }),
        );
      } else {
        const grid = renderTimeGrid({
          dates,
          resources,
          resourceGroups: this.#resourceGroups,
          view: /** @type {import("./render/dom.js").CalendarView} */ (this.view),
          events: this.#events,
          backgrounds: this.#backgrounds,
          options,
          now,
          host: {
            editable: this.#config.editable,
            isConnected: () => this.isConnected,
            announce: (message) => this.#announce(message),
            refocusEvent: (id) => this.#refocusEvent(id),
            getRangeContext: (range) => this.getRangeContext(range),
            checkInteraction: (/** @type {Parameters<CalendarViewElement["checkInteraction"]>[0]} */ input) =>
              this.checkInteraction(input),
            commitEventMove: (input) => this.#commitEventMove(input),
            commitEventResize: (input) => this.#commitEventResize(input),
            getExternalDrag: () => this.#dragExternal,
            clearExternalDrag: () => this.#clearExternalDrag(),
            getInteractionRevision: () => this.#interactionRevision,
            setExternalDropTarget: (target) => {
              this.#externalDropTarget = target;
            },
            getPreview: () => this.#preview,
            setNowIndicatorCleanup: (cleanup) => {
              this.#stopNowIndicator = cleanup;
            },
          },
          eventContent: this.#config.eventContent,
          dayHeaderContent: this.#config.dayHeaderContent,
          resourceHeaderContent: this.#config.resourceHeaderContent,
          resourceGroupContent: this.#config.resourceGroupContent,
          slotLabelContent: this.#config.slotLabelContent,
        });
        scroller.append(grid.fragment);
        this.#updateTimeGrid = grid.update;
        this.#disposeTimeGrid = grid.dispose;
      }
      this.append(scroller);
      this.#stopHeaderObservation = observeStickyHeaders(scroller);
      scroller.scrollTop = scrollTop;
      scroller.scrollLeft = scrollLeft;

      this.append(status);
    }

    if (focusKey && focusRoot.activeElement !== active) {
      const target = /** @type {HTMLElement | undefined} */ (
        [...this.querySelectorAll("[data-focus-key]")].find(
          (node) => /** @type {HTMLElement} */ (node).dataset.focusKey === focusKey,
        )
      );
      target?.focus({ preventScroll: true });
    }

    // Internal post-render work (focus, announcements, reveal visuals) must
    // finish before the public notification. Snapshot-and-clear: callbacks
    // queued from inside a drain run on the next render.
    const pending = this.#afterRenderQueue;
    this.#afterRenderQueue = [];
    for (const entry of pending) entry.run();

    // Temporal aging: one one-shot timer to the next visible event
    // boundary fires `queueRender()`; the next render recomputes states and
    // the following boundary. Cancelled/replaced on every render (so refetch
    // and navigation re-arm for free) and on `disconnectedCallback`.
    if (this.#agingTimer !== null) {
      clearTimeout(this.#agingTimer);
      this.#agingTimer = null;
    }
    // Follow painted dates, including the leading/trailing days in month view.
    const visibleScope =
      dates.length > 0 ? { start: dates[0], end: dates[dates.length - 1].add({ days: 1 }) } : null;
    const nextBoundary = nextStateChangeMs(
      this.#events,
      now.epochMilliseconds,
      options.timeZone,
      visibleScope,
    );
    if (nextBoundary !== null) {
      const delay = Math.min(Math.max(0, nextBoundary - now.epochMilliseconds), MAX_TIMEOUT_MS);
      if (delay > 0) {
        this.#agingTimer = window.setTimeout(() => {
          this.#agingTimer = null;
          if (!this.isConnected) return;
          this.#queueRender();
        }, delay);
      }
    }

    // Dispatched once the subtree exists and the render's own post-insertion
    // work has settled, so applications can integrate with rendered columns
    // without observing mutations. Listeners that mutate state simply queue
    // the next frame, like any other mutation. `partial` tells them whether
    // that subtree is the old tree reconciled in place: surviving nodes make
    // non-idempotent decoration unsafe.
    emitCalendarEvent(this, "calendar:render", { view: this.view, dates, resources, partial });
  }
}
