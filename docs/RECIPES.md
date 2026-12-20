# Integration recipes

Short, copyable adapters for data shapes the core deliberately does not parse,
and for application chrome it deliberately does not own. The calendar
consumes canonical `Temporal` values and concrete event occurrences;
everything below belongs to the application or its server.

These recipes are examples, not a general date parser. If your backend already
returns canonical named-zone strings and explicit ranges, keep them unchanged.

## 1. UTC instants to Temporal

Use this when an API returns offset-bearing ISO strings or UTC instants, and
date-only strings for all-day records.

```js
import { Temporal } from "temporal-polyfill";

const timeZone = "Europe/Brussels";

function timedBound(value) {
  if (value instanceof Temporal.ZonedDateTime) return value;
  // A named-zone string is already canonical; keep it untouched.
  if (typeof value === "string" && /\[[^\]]+\]$/.test(value)) return value;
  // An offset-bearing string represents an instant. Project it into the
  // display zone instead of guessing a wall time.
  return Temporal.Instant.from(value).toZonedDateTimeISO(timeZone).toString();
}

function mapEvent(raw) {
  if (raw.id == null || raw.start == null) {
    throw new TypeError("Expected an event with id and start");
  }
  const allDay = raw.allDay ?? /^\d{4}-\d{2}-\d{2}$/.test(raw.start);
  const start = allDay ? String(raw.start) : timedBound(raw.start);
  const end = allDay
    ? String(raw.end ?? Temporal.PlainDate.from(raw.start).add({ days: 1 }))
    : raw.end
      ? timedBound(raw.end)
      : Temporal.ZonedDateTime.from(start).add({ minutes: 30 }).toString();

  return {
    id: String(raw.id),
    title: raw.title ?? "",
    allDay,
    start,
    end,
    ...(raw.resourceId == null ? {} : { resourceId: String(raw.resourceId) }),
    classNames: Array.isArray(raw.classNames)
      ? raw.classNames
      : String(raw.classNames ?? "").split(/\s+/).filter(Boolean),
    extendedProps: raw.extendedProps ?? {},
  };
}
```

Contract points:

- `Temporal.Instant.from()` requires an offset or `Z`. An offset-less local
  datetime is **not** accepted: decide an explicit policy (server zone,
  application zone, or reject) rather than silently appending `Z`.
- Canonical timed boundaries need a named IANA zone, e.g.
  `2026-09-03T09:00:00+02:00[Europe/Brussels]`.
- Date-only input is civil. It maps to `allDay: true` and
  `Temporal.PlainDate`, never to a 24-hour instant.
- An all-day range is half-open and must cover at least one day:
  `2026-09-03` to `2026-09-04` is one day.

## 2. Several feeds in one source

The core has one `source`. Compose multiple feeds in the callback; do not
mirror a source registry.

```js
const feeds = [
  async ({ start, end, resourceIds, signal }) => {
    const query = new URLSearchParams({ start: String(start), end: String(end) });
    for (const id of resourceIds) query.append("resourceId", id);
    const response = await fetch(`/api/events?${query}`, { signal });
    if (!response.ok) throw new Error(`events: ${response.status}`);
    return (await response.json()).map(mapEvent);
  },
  async ({ start, end, signal }) => {
    const response = await fetch(
      `/api/closures?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      { signal },
    );
    if (!response.ok) throw new Error(`closures: ${response.status}`);
    return (await response.json()).map(mapEvent);
  },
];

calendar.configure({
  source: async (query) => {
    const batches = await Promise.all(feeds.map((feed) => feed(query)));
    const byId = new Map();
    for (const event of batches.flat()) byId.set(event.id, event);
    return { events: [...byId.values()] };
  },
});

await calendar.refetch();
```

Contract points:

- Pass `signal` to every request. The calendar already aborts obsolete
  requests and rejects stale completions; your adapter must not defeat that.
- `resourceIds: []` means **no resource filter**, not "load nothing".
- Namespace or validate ids. One feed overwriting another feed's id is an
  application bug, not a calendar feature.
- Decide partial-failure behavior explicitly. `Promise.all` fails the whole
  load and keeps the previous valid state; `Promise.allSettled` can merge the
  successes and report the failures separately.
- `configure({ source })` does **not** load data. Call `refetch()`
  (or navigate) to start it.

## 3. RRULE and iCalendar occurrences

Recurrence expansion is outside the core by design. Expand concrete
occurrences for the requested range, then hand them to the calendar.

```js
async function expandSeries(series, start, end) {
  // Server-side or adapter-side expansion with your recurrence library.
  const occurrences = await recurrenceLibrary.expand(series, { start, end });
  return occurrences.map((occurrence) => ({
    id: occurrence.id,
    title: series.title,
    allDay: occurrence.allDay,
    start: occurrence.start, // PlainDate or zoned string
    end: occurrence.end,     // exclusive
    resourceId: occurrence.resourceId ?? series.resourceId,
    extendedProps: {
      seriesId: series.id,
      occurrenceId: occurrence.id,
      ...occurrence.extendedProps,
    },
  }));
}

calendar.configure({
  source: async ({ start, end, resourceIds, signal }) => {
    const rows = await fetchSeries({ start, end, resourceIds, signal });
    const expanded = await Promise.all(rows.map((row) => expandSeries(row, start, end)));
    return { events: expanded.flat() };
  },
});
```

Contract points:

- Pass **occurrences**, not recurrence rules. Each occurrence has its own
  canonical `start`/`end` and a stable `id`.
- Expand for the visible range. The calendar will not expand a series that
  starts before or ends after the request.
- Keep the series identity in `extendedProps` so an occurrence click can open
  the series editor or scope an exception.
- Apply cancellations, overrides and timezone rules before the calendar sees
  the occurrence.
- `end` stays exclusive. An all-day occurrence still needs at least one day.

## 4. One endpoint for events, backgrounds and resources

Some backends return a coherent schedule in one response. Return that
snapshot directly from the source; no request-sharing side channel
is needed.

```js
calendar.configure({
  source: async ({ start, end, signal }) => {
    // This endpoint owns resource discovery; do not constrain it with the
    // previously rendered resource ids.
    const query = new URLSearchParams({ start: String(start), end: String(end) });
    const response = await fetch(`/api/schedule?${query}`, { signal });
    if (!response.ok) throw new Error(`schedule: ${response.status}`);
    const data = await response.json();
    return {
      events: data.events.map(mapEvent),
      backgrounds: data.backgrounds.map(mapBackground),
      resources: data.resources.map(mapResource),
    };
  },
});

await calendar.refetch();
```

Contract points:

- One response publishes one atomic snapshot. An invalid collection means no
  collection is replaced.
- Omit a property when the endpoint does not own that collection. Static
  resources can remain direct assignments (`calendar.resources = rooms`)
  while the source returns only `events` and `backgrounds`.
- Dynamically returned resources replace the rendered resources without
  re-entering the source. Application filter criteria belong in the callback
  closure; call `refetch()` explicitly when they change.
- Composition stays in the callback when separate endpoints really exist:
  `Promise.all([loadEvents(query), loadBackgrounds(query)])`, then return
  `{ events, backgrounds }`.

## 5. Filter resources

Resource filtering is application state, not a third resource source. Capture
the selected/filter criteria in the source closure and decide whether
filtering happens on the server or locally.

Server-side filtering:

```js
const filters = { query: "" };

async function loadSchedule({ start, end, signal }) {
  // Do not constrain this text filter with `resourceIds`: those ids are
  // derived from the previous response and would make narrowing permanent.
  const query = new URLSearchParams({ start: String(start), end: String(end), q: filters.query });
  const response = await fetch(`/api/schedule?${query}`, { signal });
  if (!response.ok) throw new Error(`schedule: ${response.status}`);
  return response.json();
}

calendar.configure({
  source: async (scope) => {
    const data = await loadSchedule(scope);
    return {
      events: data.events,
      backgrounds: data.backgrounds,
      resources: data.resources,
    };
  },
});

filterInput.addEventListener("input", debounce(() => {
  filters.query = filterInput.value;
  void calendar.refetch();
}));
```

Local filtering keeps one broad response authoritative and projects it into
the calendar. A projection is new arrays of the same input objects, not
mutation of canonical objects. Project every collection together: resource
columns follow `resources`, but month, list and solo views do not use that
collection as an implicit event filter.

```js
const allResources = await fetchResources();
const allEvents = await fetchEvents();
const allBackgrounds = await fetchBackgrounds();

function publishFilteredSchedule() {
  const resources = allResources.filter((resource) => matchesFilter(resource, filters.query));
  const ids = new Set(resources.map((resource) => resource.id));

  calendar.setData({
    resources,
    events: allEvents.filter((event) => ids.has(event.resourceId)),
    backgrounds: allBackgrounds.filter(
      (background) => background.resourceId == null || ids.has(background.resourceId),
    ),
  });
}

publishFilteredSchedule();
```

This example keeps global backgrounds and drops events whose resource is not
selected. Whether resourceless events remain visible, and what an empty
selection means, is application policy; put that decision directly in the
projection.

Do not use resources returned by the source as a trigger for another implicit
load: the calendar deliberately does not re-enter the source that produced
them. Filter changes are explicit application intent and call `refetch()`
(for server filtering) or `setData()` (for a local projection).

## 6. Navigate from a month day

A month day is a civil day, not a 24-hour timed slot. Treat its selection as
navigation intent when the application wants a detailed day view:

```js
calendar.addEventListener("calendar:select", (event) => {
  if (calendar.view !== "month" || !event.detail.allDay) return;

  // The month cell already means “open this day” here; do not create an
  // all-day event as a side effect.
  event.preventDefault();
  const day = event.detail.start; // Temporal.PlainDate
  calendar.setView("day");
  void calendar.gotoDate(day);
});
```

Contract points:

- an all-day `detail.start` stays a `Temporal.PlainDate`; do not turn it
  into midnight in the calendar zone before navigating.
- Set the view and date through the public API. If both changes should share
  one load in a future explicit-loading contract, the application can already
  keep that decision in one place.
- External navigation links can compute their targets with the public
  `dates.stepAnchor()`, `dates.getVisibleDates()` and `dates.getViewRange()`
  helpers rather than duplicating hidden-day and rolling-view rules.

## 7. Compose a move workbench

A move workbench is application-owned state: a queue of events waiting for a
new placement. The calendar supplies the draggable anchor, preview geometry,
hit target and final mutation; it does not own the queue.

```js
const queue = createWorkbench(); // application/demo state machine

for (const node of document.querySelectorAll("[data-workbench-item]")) {
  calendar.addExternalDrop(node, { eventId: node.dataset.eventId }, { duration: { minutes: 30 } });
}

calendar.addEventListener("calendar:externaldrop", (event) => {
  const { payload, time, date, resourceId, allDay } = event.detail;
  const item = queue.items.find((entry) => entry.eventId === payload.eventId);
  if (!item) {
    event.preventDefault();
    return;
  }

  const canonical = calendar.getEventById(item.eventId);
  const targetAllDay = allDay === true;
  if (!canonical || canonical.allDay !== targetAllDay) {
    event.preventDefault(); // this example does not convert timed/civil events
    return;
  }

  const current = targetAllDay
    ? { start: date, end: date.add({ days: item.dayCount ?? 1 }), resourceId }
    : { start: time, end: time.add({ minutes: item.minutes ?? 30 }), resourceId };
  const moved = calendar.moveEvent(item.eventId, current);
  if (!moved) {
    event.preventDefault(); // keep the item in the queue
    return;
  }

  queue.complete(item.eventId);
});
```

Contract points:

- The payload is opaque to the calendar; only the application knows which
  queue entry it names.
- `moveEvent()` is the single write path. The workbench never edits canonical
  event objects or rendered nodes.
- A refused move calls `preventDefault()` and leaves the item queued; the
  queue is the guarantee that nothing disappears.
- `demo/workbench.js` is a small reusable state machine for the queue itself.
  Persistence, activation shortcuts and multi-item placement policies remain
  application workflow.

## 8. Wire an external toolbar

Toolbars are application chrome. The calendar exposes what one needs:
`prev()`, `next()`, `today()`, `setView()`, `view`, `getVisibleRange()` and
the `calendar:render` event.

```html
<nav class="toolbar">
  <button type="button" data-nav="prev" aria-label="Previous">‹</button>
  <button type="button" data-nav="today">Today</button>
  <button type="button" data-nav="next" aria-label="Next">›</button>
  <span class="toolbar-label" aria-live="polite"></span>
  <button type="button" data-view="week">Week</button>
  <button type="button" data-view="list">List</button>
</nav>
```

```js
const toolbar = document.querySelector(".toolbar");
const label = toolbar.querySelector(".toolbar-label");

toolbar.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.nav) calendar[button.dataset.nav]();
  if (button.dataset.view) calendar.setView(button.dataset.view);
});

// Civil dates formatted at UTC midnight with a UTC formatter. This UTC is a
// formatting convention that keeps the civil day, not the events' time zone.
const toDate = (date) => new Date(`${date}T00:00:00Z`);
const formatter = new Intl.DateTimeFormat(locale, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

calendar.addEventListener("calendar:render", () => {
  const { start, end } = calendar.getVisibleRange();
  label.textContent = formatter.formatRange(toDate(start), toDate(end.subtract({ days: 1 })));
  for (const button of toolbar.querySelectorAll("[data-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === calendar.view));
  }
});
```

Contract points:

- `getVisibleRange().end` is exclusive: subtract one day for the label.
- Sync on `calendar:render`, not on the click. It also covers navigation and
  view changes made from code, and option changes (`dayCount`, `hiddenDays`)
  that change the range without moving the anchor.
- `formatRange()` merges the shared month and year the way the locale
  expects (in `en-GB`: `3–9 Nov 2026`, `28 Oct – 3 Nov 2026`), and collapses to one date
  when both ends are the same day.
- `aria-pressed` suits plain toggle buttons. Inside a `role="menu"`, use
  `role="menuitemradio"` with `aria-checked` instead, not both.
- To keep `?date=&view=` in the URL, write it with `history.replaceState()`
  on `calendar:datechange` and `calendar:viewchange`.

## 9. Drive the calendar from a `<date-calendar>`

A mini month (for example `<date-calendar>` from `@lekoala/date-picker`) is a
composition peer: it owns its grid and keyboard focus, the calendar owns the
agenda, and the application connects them.

```html
<date-calendar id="mini" selection="none" first-day="1"></date-calendar>
```

```js
const FIRST_DAY = 1; // Monday, the same value for both components
calendar.configure({ firstDay: FIRST_DAY });

// A click on a day is navigation, not a selection.
mini.addEventListener("dateactivate", (event) => {
  calendar.gotoDate(event.detail.date);
});

let lastAnchor = "";
calendar.addEventListener("calendar:render", () => {
  const anchor = calendar.date.toString();
  // Only follow the anchor when it actually moved: the user can browse the
  // mini month freely, and an unrelated render must not pull it back.
  if (anchor === lastAnchor) return;
  lastAnchor = anchor;
  mini.focusedDate = anchor;
});
```

Contract points:

- `selection="none"`: activating a day moves the agenda and the mini month
  never holds a value.
- Assigning `focusedDate` does not steal focus from the agenda.
- Derive `first-day` and `firstDay` from one application setting. The
  calendar does not push its options to other components. It numbers
  weekdays ISO-style (`1` = Monday … `7` = Sunday, `0` accepted for Sunday);
  check the numbering the mini month documents before sharing a raw value.
- `calendar:render` with the anchor guard covers every way the anchor moves,
  including `gotoDate()` from code and `prev()`/`next()`.

## 10. Long-scroll, read-only programme board

For a festival or conference page where days stack in the document, give each
day its own read-only `resourceDay` calendar and let the page own the scroll.

```html
<header class="app-bar">…</header>
<section class="day">
  <h2>Sunday, 27 December</h2>
  <calendar-view view="resourceDay" date="2026-12-27" slot-min="10:00" slot-max="24:00"></calendar-view>
</section>
```

```css
.day calendar-view {
  --calendar-sticky-top: 4rem; /* height of the sticky .app-bar */
}
```

```js
calendar.configure({
  timeZone: "Europe/Brussels",
  editable: false,
  scroll: "page",
  slotLabelInterval: 30,
  pxPerMinute: 2.6,
  cornerContent: ({ corner }) => (corner === "resource" ? "CET · UTC+1" : null),
});
calendar.resources = tracks.map((track) => ({
  id: track.id,
  title: track.title,
  selectable: false,
  droppable: false,
}));
calendar.events = sessions;
```

Contract points:

- `editable: false` plus `selectable: false` / `droppable: false` resources
  removes selection, drag and resize without disabling `calendar:eventclick`
  or keyboard focus on cards.
- `scroll: "page"` removes the inner scrollport; the nearest ancestor scroller
  (usually the viewport) owns vertical and horizontal scrolling, and
  `scrollToTime()`, reveal and pointer autoscroll follow it. Sticky headers
  pin below the application bar at `--calendar-sticky-top` (keep the default
  `0px` when nothing overlays the top).
- `cornerContent` fills the top-left timezone cell instead of a CSS
  pseudo-element on a renderer-owned node.
- Each stacked calendar keeps its own range, source and reveal target. If the
  page needs one request for all days, fetch once in the application and feed
  each day's snapshot. `demo/programme.html` is the reference implementation.

## Further reading

- [API](API.md)
- [Views and all-day rules](VIEWS.md)
- [Async sources and realtime](DATA_AND_REALTIME.md)
- [Integration boundaries](INTEGRATION.md)
- [FullCalendar migration guide](MIGRATING_FROM_FULLCALENDAR.md)
