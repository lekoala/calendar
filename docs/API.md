# API

The seams below are implemented and covered by the test suites. Anything
still unstable is additive: a 0.x minor may add options, not silently
change existing behaviour.

## Registration

Main import has no custom-element registration side effect:

```js
import { CalendarViewElement, defineCalendarView } from "@lekoala/calendar";
```

Explicit side-effect entry:

```js
import "@lekoala/calendar/define";
```

Applications may subclass/register a different tag name.

## Element

Working default tag:

```html
<calendar-view view="week" date="2026-09-03"></calendar-view>
```

Simple serializable configuration may become attributes. Functions/structured behavior remain JS-only.

## View policy

`setView(view)` takes a single view name. `resources`, `date` and other state remain separate properties. The core never infers the view from `resources.length`.

A solo `timeGrid` with several resources and a `resourceTimeGrid` with one resource are both legitimate, even if an application rarely uses them. View switching preserves the anchor date, vertical scroll and reusable event data where defined. Horizontal scroll is intentionally not contractual: column counts differ between solo and resource grids, so the browser may clamp.

Column derivation follows the view:

```js
isResourceView(view)
  ? getResourceColumns(resources, dates)
  : getTimeGridColumns(dates)
```

A `resourceTimeGrid` with no resources renders an explicit empty state.

Resource views use grouped headers: a `resourceGroupContent({ group, resources, element })` row spans each group's member columns, then `resourceHeaderContent({ resource, dates, element })` runs once per resource in a row spanning its date columns; `dayHeaderContent({ date, resource, element })` runs once per column.

## Event model

```js
{
  id: "event-1",
  title: "Event",
  start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
  end: "2026-09-03T09:30:00+02:00[Europe/Brussels]",
  resourceId: "resource-a",
  editable: true,
  movable: true, // defaults to editable when undefined
  resizable: true, // defaults to editable when undefined
  classNames: [],
  extendedProps: {}
}
```

Resolution:

```text
event.movable ?? event.editable ?? calendar.editable
event.resizable ?? event.editable ?? calendar.editable
```

Every flag is optional, and normalization never fills one in: an event that
omits `editable` stays undecided so `configure({ editable: false })` reaches
it. A read-only calendar is therefore a single call, and an event that opts
back in with `editable: true` still outranks it.

Internally the calendar uses Temporal only. A timed event takes a
`Temporal.ZonedDateTime` or an ISO string with offset/timezone, normalized
toward `calendar.timeZone`; events exposed to render hooks and DOM events
carry `Temporal.ZonedDateTime` values.

An all-day event carries `allDay: true`, explicit (never auto-detected), and
rides **civil dates** instead of instants:

```js
{
  id: "closure-1",
  title: "Atrium closure",
  allDay: true,
  start: "2026-09-03",   // Temporal.PlainDate, or a YYYY-MM-DD string
  end: "2026-09-06",     // exclusive, same [start, end) contract as timed
  resourceId: "resource-a",
}
```

The two boundary types are strict: `allDay: true` accepts only civil input,
`allDay: false`/absent only zoned input, and a mismatch throws. In canonical
state, `calendar.events` items and `getEventById(id)` return a
`Temporal.PlainDate` for all-day `start`/`end`, so a consumer can tell the
two apart by type instead of by flag. Projecting both to their local
midnights in `calendar.timeZone` is what makes an all-day range comparable
to timed events (`getEventOverlaps`), and two consecutive civil midnights
span the real 23-/25-hour DST day without the civil day changing meaning.

Wall-clock targets on transition days follow one explicit rule per input
path, which performance work must not change silently: pointer and
selection targets convert wall minutes with Temporal's default
("compatible") disambiguation, so a nonexistent spring-forward time shifts
forward to the first valid instant and a repeated autumn time resolves to
its earlier occurrence; keyboard nudges instead add elapsed
minutes/duration on the instant timeline. On a transition day the two paths
can therefore land an hour apart for the same nominal wall target.
Unifying them is a deliberate product decision requiring its own browser
tests on spring-forward and fall-back dates, not a side effect of an
optimization.

All-day scope in the time grid is the **lane**: see config `allDaySlot` and
VIEWS. All-day ranges are civil and half-open, and must cover **at least one
day**: `end` must be after `start` (`2026-09-03` to `2026-09-04` is one day).
An empty range is rejected by normalization and by `resizeEvent()`. All-day
events resize by day edges through the API, pointer handles and
`Alt` + arrows; only a visible true edge exposes a handle. Month and list
render all-day events as their civil-day chips/rows already; `allDaySlot:
false` hides them from time grids only.

## Resource model

```js
{
  id: "resource-a",
  title: "Resource A",
  selectable: true,
  droppable: true,
  groupId: "suite",     // optional single-level visual group
  classNames: [],
  extendedProps: {}
}
```

Potential future fields: `order`, rendering metadata. Avoid hierarchy API until a concrete workflow exists.

## Resource groups

One-level visual grouping for resource views. Groups label and order columns only: they never select, filter or constrain their members, so filtering stays application-side through application-owned resource criteria.

```js
calendar.resourceGroups = [
  { id: "suite", title: "Suite" },
  { id: "hall", title: "Hall" },
];
```

- `resource.groupId` binds a resource to a group; an id not declared in `resourceGroups` or a missing `groupId` trails in an ungrouped block with no group header.
- Group order is the `resourceGroups` array order, and the `resources` array order is preserved within a group. Columns are ordered accordingly in resource views; `calendar.resources` itself keeps the application-provided order.
- The first declaration of a group id wins; later duplicates are ignored, so a resource is never rendered twice.
- A declared group with no matching resource renders nothing.
- `resourceGroupContent({ group, resources, element })` joins the content-hook family, once per rendered (non-empty) group.
- Single level by design: no nesting, no expand/collapse, no tree grid. `resourceGroups` configured while a solo view is active are inert.

## Background model

```js
{
  id: "background-a",
  resourceId: "resource-a",
  start: "...",
  end: "...",
  allDay: false,          // optional; all-day backgrounds take PlainDate dates
  classNames: [],
  extendedProps: {}
}
```

No built-in semantic type. A background without `resourceId` is global and applies to every resource column; an event without `resourceId` is hidden in resource views (see view policy). An `allDay` background ("the room is closed this week") uses the same civil boundary types as all-day events, paints the full-height lane tint in time grids, and must cover at least one civil day. Month never renders backgrounds; list renders them as rows only when `listBackgrounds` opts in (see below).

## Configuration

```js
calendar.configure({
  timeZone: "Europe/Brussels",
  locale: "fr",
  labels: { more: "+{hidden} en plus", noEvents: "Aucun évènement" },
  snapDuration: Temporal.Duration.from({ minutes: 15 }),
  defaultTimedEventDuration: Temporal.Duration.from({ minutes: 30 }),
  monthEventLimit: 3,
  firstDay: 1,
  hiddenDays: [],
  dayCount: 4,
  slotLabelInterval: 60,
  allDaySlot: true,
  scroll: "internal", // or "page"
  listBackgrounds: false,
  source,
  eventContent,
  dayHeaderContent,
  resourceHeaderContent,
  resourceGroupContent,
  cornerContent,
  slotLabelContent,
  moreLinkContent,
  backgroundContent,
  interactionPolicy,
});
```

`timeZone` is the IANA zone civil boundaries project into and wall times
render in. It defaults to `UTC` — deliberately neutral: without an
explicit zone a Brussels-dated fixture would silently paint Brussels
midnights and wall times. Set it to the deployment zone
(`configure({ timeZone: "Europe/Brussels" })`); events keep their own
zone in canonical state and convert at paint time.

`locale` is a BCP 47 tag for default presentation: day headers, axis labels
and the month weekday row render through `Intl`, and an explicit
`configure({ locale })` suggests `firstDay` when none is set (FullCalendar
parity: `en-US` weeks start Sunday, `fr` weeks Monday; an explicit `firstDay`
always wins). Resolution is `configure({ locale })`, then the `lang`
attribute, then the document language; blank means the runtime default.
Only the explicit option feeds date derivation: `lang`/document language
localize text, never temporal math, so which dates exist cannot shift with
the document. Content hooks stay authoritative:
`dayHeaderContent`, `slotLabelContent`, `eventContent` and `moreLinkContent`
replace the localized defaults wherever they return content.

`labels` overrides the fixed English strings merged over the defaults
(`noEvents`, `noResources`, `more` with a `{hidden}` placeholder,
`calendarRegion`, `untitledEvent`, `allDaySlotLabel`). There is no locale data bundle to load:
`Intl`/`Temporal` already carry CLDR, so translating the core is one
`configure({ labels })` call; fetching a translation file stays an
application concern.

`snapDuration` controls pointer snapping. `defaultTimedEventDuration` controls the hover preview and single-click creation proposal. An explicit drag selection carries its own `start/end` and does not depend on it. `monthEventLimit` caps the event chips per month day cell before the `+n more` button.

`monthEventOrder(a, b)` optionally compares normalized events for month
presentation only. Return a negative number to place `a` first, a positive
number to place `b` first, or zero to use the default start-instant order.
Equal starts retain source order. The comparator must be synchronous and
must not mutate events or calendar state. Setting it to `undefined` restores
the default. It runs before `monthEventLimit`: visible chips, native Tab
order and the full `calendar:moreclick` event array share the resulting
order. It does not reorder `calendar.events`, interpret `extendedProps`,
change time-grid layout or affect list order. Month combines events from
all resources, so the comparator applies across resource assignments.
Incremental mutations and source refetches use it on the next render.

```js
calendar.configure({
  monthEventOrder: (a, b) => (a.title ?? "").localeCompare(b.title ?? ""),
});
```


`firstDay` and `hiddenDays` use the ISO weekday numbering Temporal exposes, `1` = Monday through `7` = Sunday. `0` is accepted as an alias for Sunday, since that is what `Date.prototype.getDay` returns and the two conventions agree on every other day. `firstDay` sets where a civil week starts, for both week anchoring and month week derivation. `hiddenDays` lists weekdays that are never rendered; hiding all seven is ignored rather than rendering an empty calendar.

`dayCount` overrides the visible-day count of rolling views (`day`, `threeDays`, `resourceDay`, `resourceThreeDays`, `list`): `view: "day"` plus `dayCount: 4` is a four-day rolling window, no new view name needed, and `threeDays`/`resourceThreeDays` stay convenient presets for `3`. It counts visible days, so hidden days stretch the civil span without shortening the count; `configure()` rejects a non-positive or non-integer value. `week` and `month` ignore it: a week stays the civil week containing the anchor, then drops hidden days. `prev()`/`next()` page rolling views by the effective visible count and week-anchored views by whole weeks.

`dayCount` follows FullCalendar v6 semantics: it guarantees the requested number of visible days, regardless of `hiddenDays`; hidden days therefore extend the underlying civil range.

`slotLabelInterval` is the number of minutes between time axis labels. It is a density policy, not a format: what a label reads is `slotLabelContent`'s business.

`allDaySlot` controls the all-day lane in time grids. It defaults to `true`, and the lane renders only when an all-day event or background is visible in the current range (an empty lane takes no space). `false` hides all-day events/backgrounds from time grids deliberately; month and list remain date-driven and keep showing them.

`scroll` chooses which element owns scrolling. `"internal"` (the default) keeps the calendar's own scroller, capped at `70vh` with both axes scrolling. `"page"` gives the calendar an overflow-visible scroller (`.cv-scroller.cv-scroller-page`): the nearest scrolling ancestor — usually the document viewport, or a body that is itself the scroll container — owns vertical and horizontal scrolling, so a long read-only schedule can flow as one page. A wrapper that should not own vertical scrolling must not declare `overflow-x: auto` alone: CSS then computes `overflow-y: auto` too, and that wrapper becomes the scroll owner. `scrollToTime()`, timed reveal and pointer autoscroll follow the owner. Set `--calendar-sticky-top` to the height of any sticky application bar above the calendar (leave it at `0px` in internal mode; see [VIEWS](VIEWS.md#geometry-seams)). Switching `scroll` re-renders with the matching scroller.

Everything here is set through `configure()` rather than through attributes. Content hooks cannot be attributes at all, and keeping the options that drive date derivation in one place avoids an attribute-versus-property precedence rule. Serializable options may still gain attributes later. Time-grid bounds are the exception: `slot-min` and `slot-max` are attributes only, and `configure({ slotMin })` does not translate them.

Configuration and collection setters validate at entry, synchronously:

- `configure()` throws a `TypeError` before merging anything when a numeric option is not a finite positive number (`pxPerMinute`, `slotLabelInterval`), a duration does not resolve to a positive whole number of minutes without a relative-to anchor (`snapDuration`, `defaultTimedEventDuration` — calendar-unit durations such as `{ months: 1 }` and fractional minutes such as 90 seconds are rejected, because every consumer adds integer `{ minutes }` fields), `dayCount` is not a safe positive integer, `firstDay`/`hiddenDays` are not ISO weekdays, `timeZone` is not a valid IANA name, `locale` is not a valid BCP 47 tag (a blank string stays valid and means no locale), `editable`/`allDaySlot` are not booleans, `scroll` is neither `"internal"` nor `"page"`, `listBackgrounds` is neither boolean nor predicate, or a hook/source/policy option is not a function. The JavaScript surface does not coerce: `dayCount: "7"` or `pxPerMinute: true` are rejected, never reinterpreted (HTML attributes remain the string-parsing surface). A rejected call leaves the running configuration untouched.
- The `events`, `resources` and `backgrounds` setters normalize the whole collection before replacing state, and reject duplicate ids after normalization (`42` and `"42"` are the same id); `resourceGroups` keeps its long-standing first-wins rule for duplicate group ids, since grouping is ordering and labels only. `addEvent()` likewise refuses an id that is already present. A malformed item — a string `classNames` or one with non-string entries, non-plain-object `extendedProps` (a `Map`, `Set` or class instance would lose its content in a spread), an empty id — throws instead of being silently reinterpreted.
- `source` must resolve to an object; every collection it contains must be a valid array. A missing return value, `null` or a non-array collection is a load error, not an empty result. `calendar:loaderror` fires and no collection publishes, so a valid events payload never lands alongside an invalid backgrounds payload. (Assigning `calendar.events = null` directly remains the explicit way to clear a collection.)
- Assigning `calendar.date` validates synchronously and throws for an unparseable value, instead of surfacing an unhandled rejection from `gotoDate()`.

## Source

The source is one range-scoped callback returning a coherent data snapshot:

```js
calendar.configure({
  source: async ({ start, end, signal }) => {
    const data = await fetchSchedule({ start, end, signal });
    return {
      events: data.events,
      backgrounds: data.backgrounds,
      resources: data.resources,
    };
  },
});
```

`start/end` are `Temporal.PlainDate` values and `end` is exclusive.
`resourceIds` reflects the rendered resources at the start of the request,
not the renderer type:

```text
timeGrid + resource A -> ["resource-a"]
resourceTimeGrid A+B  -> ["resource-a", "resource-b"]
calendar without resources -> []
```

`[]` means no resource filter. Showing nothing when nothing is selected is an application policy, not encoded in this contract.

Do not forward `resourceIds` blindly when the response itself owns
`resources`: those ids are derived from the resources rendered when the
request starts, so a response that narrows them would otherwise become the
constraint of the next broader request. Forward `resourceIds` when resource
selection is application-owned and stable (typically when the source does not
return `resources`), or use separate application-owned filter criteria in the
callback closure when the source dynamically discovers resources.

Every property of the result is optional. The calendar normalizes all present
collections before publishing any of them:

| Result | Meaning |
| --- | --- |
| property absent | collection not concerned |
| `events: []` | replace events with an empty collection |
| `events: [...]` | replace events |
| `resources: [...]` | replace rendered resources |
| `events: null`, `events: undefined`, or a non-array | load error |
| any invalid collection | no collection publishes |

The same rules apply to `backgrounds` and `resources`. A collection present
with an `undefined` value is still present: omit the property instead when it
is not concerned.

`source` may publish dynamically discovered resources. Their publication does
not re-enter the source: otherwise the response would invalidate the scope
that produced it. Resource selection and filter criteria remain application
state. Capture them in the source callback and call `refetch()` when
they change. The next query still receives the resource ids rendered at that
moment, because that is the visible scope the request is for; whether those
ids should constrain the endpoint is the distinction described above.

For application-owned snapshots, `setData()` is the synchronous counterpart
of the same publication path:

```js
calendar.setData({ events, backgrounds, resources });
```

Absent properties stay untouched; present properties replace their collection
atomically. A rejected payload throws before any state changes.

Separate endpoints are composed inside the callback when one endpoint does
not own the whole snapshot:

```js
calendar.configure({
  source: async (query) => {
    const [events, backgrounds] = await Promise.all([
      fetchEvents(query),
      fetchBackgrounds(query),
    ]);
    return { events, backgrounds };
  },
});
```

During a single `refetch()`, the source receives one `AbortSignal` and
the query parameters (`start`, `end`, `resourceIds`). A new refetch creates a
new signal and aborts the previous one. The query object itself is not
guaranteed to be shared: key per-request state by `signal`. If the source
rejects or returns invalid data, the refetch publishes nothing. Passing the
removed `eventSource` or `backgroundSource` options to `configure()` throws a
`TypeError` instead of being ignored, even when the value is `null` or
`undefined`; remove those keys rather than clearing them.

Pending work is also invalidated when the configured source, the time zone,
the effective range or the rendered resource IDs change. Outside
navigation methods, use `refetch()` to load the new scope.

## Navigation

Without a `date` attribute, the element anchors on today in the configured
time zone and reflects that date on connection. A zone change recomputes
this implicit anchor. Providing a `date` attribute or calling `gotoDate()`
pins the civil date until the attribute is removed; removal restores the
implicit anchor, including its reflection on the next zone change.

```js
calendar.setView("week")
calendar.gotoDate("2026-09-03")
calendar.getVisibleRange()
calendar.refetch()
calendar.prev()
calendar.next()
calendar.today()
calendar.scrollToTime("10:00")
```

`gotoDate()` returns the source reload it triggered, so callers that must
act on the loaded state can await a single load instead of firing a second
one. Ignoring the return keeps the previous fire-and-forget behavior.
`prev()`, `next()` and `today()` return the same promise, so every navigator
can be awaited uniformly.
An aborted load settles its public promise as soon as it is canceled.
A source that ignores cancellation can finish later without publishing its data.

The DOM-free `@lekoala/calendar/dates` subpath exposes the same civil
navigation derivation as the element, for browser or server JavaScript. The
package root re-exports the same object for browser consumers, but evaluating
the root also evaluates the custom-element class:

```js
import { dates } from "@lekoala/calendar/dates";

dates.getViewRange(date, view, options);    // half-open source range
dates.getVisibleDates(date, view, options); // rendered columns/groups
dates.stepAnchor(date, view, 1, options);   // next anchor (-1 for previous)
dates.getDayCount(view, options);           // rolling view length or null
dates.isResourceView(view);                 // view classification helpers
```

The navigation helpers answer respectively which period to load, which days
will be rendered, and where navigation lands. Hidden days shrink rendered
weeks but extend rolling views so their effective `dayCount` remains visible;
range ends are exclusive; month steps by calendar months. Shared JSON
conformance fixtures live in `test/fixtures/date-navigation.json` so a
non-JavaScript implementation can verify the same cases. The smaller
mini-calendar helpers (`getMonthWeeks`, `startOfWeek`, `toPlainDate`) remain
on the same object.

A malformed `date` attribute (`date="nope"`) does not throw inside the
render frame: the anchor falls back to today in the configured zone and the
element warns once, keeping the last rendered tree readable. Likewise an
invalid `slot-min`/`slot-max` string falls back to its default, and a span
that would end at or before its start resets both bounds to the defaults.

`scrollToTime()` is charitable before the first render: a call made while
the grid does not exist yet (typical page-init order) is recorded and
applied once the first render has produced the scroller, last write
winning; the flush applies it to the scroll owner active at that moment.
The return value is always the requested pixel offset, applied or not. In
`scroll: "page"` mode the nearest ancestor scroller, a body that scrolls
itself, or the window is moved instead of `.cv-scroller`, and the resolved
sticky top offset is subtracted so the time lands below the pinned headers.

## Reveal

Search happens outside the core; the result carries the anchor, so the
calendar knows where to go — no data waiter, no scanning of unseen periods:

```js
// In-range: never navigates, never reloads. `true` means the event exists
// in canonical state, its date belongs to the current rendered range, and
// the reveal has been scheduled — not that the view renders a node (a month
// event behind `+n more` stays hidden). `false` means the event is unknown
// or its date is outside the current rendered range.
const shown = calendar.revealEvent("event-1", { focus: false, highlight: true });

// Out-of-range: gotoDate (awaited as its single load) + refetch, then the
// same contract. `true` means navigation/loading won and the reveal was
// scheduled; a concurrent navigation winning meanwhile resolves `false`.
const found = await calendar.reveal({
  eventId: "event-1", // required: range-only navigation is gotoDate()
  date: "2026-09-20", // date || start required
  start: "2026-09-20T10:00:00+02:00[Europe/Brussels]",
  focus: false, // default: scroll + highlight, focus stays where it is
  highlight: true,
});
```

Reveal is view-agnostic: time grids scroll precisely (`scrollToTime`, then
`scrollIntoView`), the all-day lane, month and list scroll the node into
view with `{ block: "nearest", inline: "nearest" }`. The highlight is a
temporary `.cv-reveal` + `data-revealed="true"` on the node, cleared after
~2 s or when the node is removed. A
successful reveal announces the event through the live region even with
`focus: false`. There is no refusal taxonomy: `false` covers every miss
(unknown event, date outside the rendered range).

## Range preview

Evidence for an application-proposed placement — server slot proposals, an
armed workbench target — while **no calendar gesture is running**. Where a
pointer drag has its internal ghost, an external drag its placement ghost
and a selection its select ghost, `previewRange()` is the programmatic
counterpart: an app-owned target without a synthetic drag. Non-pointer
workflows ("I know where I want it, show me before I commit") are exactly
what makes this primitive public.

```js
// Timed range only, the exact same canonical normalization as events (a
// civil or empty range throws). `void`: the paint rides the next render.
calendar.previewRange({
  start: "2026-09-20T14:00:00+02:00[Europe/Brussels]",
  end: "2026-09-20T14:30:00+02:00[Europe/Brussels]",
  resourceId: "room-b", // optional
  reason: "…", // optional refusal reason, see below
});
calendar.clearPreview();
```

- Painted with the same slice/geometry primitives as events: one overlay
  per touched column, so a multi-day range draws one per day, clipped to
  `slotMin`/`slotMax` like an event. `pointer-events: none`, `aria-hidden`,
  never focusable, never a dispatch source (`calendar:select` is untouched)
  and never a policy check — this is already-evaluated evidence, not an
  interaction.
- Resource scoping follows the event rule (`eventBelongsToColumn`): solo
  columns accept any range (even one carrying a `resourceId`); resource
  views require an exact `resourceId`, so `null` paints nothing there.
- It is `void` and it is render state: it persists across navigation and
  re-renders until replaced or cleared, and paints nothing where the
  current view cannot represent it (month/list have no time geometry;
  out-of-range days and hidden resources draw nothing). Interaction ghosts
  paint above it.
- `reason` marks the proposal as refused: the overlay takes the
  `cv-invalid` styling and exposes the reason through `data-reason`,
  exactly like a refused drag mirror, so an application that knows the
  proposal would be rejected can show that verdict before the commit is
  ever attempted.
- `clearPreview()` is a no-op when nothing is set.

## Civil date helpers

External navigators (mini-calendars, custom headers, server-side toolbar
generation) reuse the same civil derivation as the grid instead of
hand-rolling month math. One object with three access paths to the same
reference:

```js
// DOM-free ESM subpath, safe in server JavaScript.
import { dates } from "@lekoala/calendar/dates";

// Browser consumers may also use the package root.
// import { dates } from "@lekoala/calendar";

// Classic-script consumers (e.g. over file://) reach the exact same object
// through the registered element class.
const { dates: classicDates } = customElements.get("calendar-view");
```

- `dates.getMonthWeeks(date, { firstDay, hiddenDays })` — the true civil
  weeks of the anchor month: full 7-day rows from `firstDay`, 4 to 6 rows
  depending on the month, never padded. Fixed-height grids are a
  presentation choice and pad on the consumer side. Rows stay rectangular
  only without hidden days.
- `dates.startOfWeek(date, firstDay)` — first civil day of the containing
  week.
- `dates.toPlainDate(value)` — accepts `Temporal.PlainDate` or ISO strings.
- `dates.getViewRange(date, view, options)` — half-open civil range covering
  the rendered days, suitable for a source query.
- `dates.getVisibleDates(date, view, options)` — rendered dates after week
  anchoring, rolling counts and hidden days.
- `dates.stepAnchor(date, view, direction, options)` — previous/next anchor
  using the same paging rules as the element.
- `dates.getDayCount(view, options)` — effective visible-day count of a
  rolling view, or `null` for week/month/unknown views.
- `dates.isKnownView(view)`, `dates.isResourceView(view)`,
  `dates.isMonthView(view)` and `dates.isWeekAnchoredView(view)` — the same
  view classification rules as the core, so applications do not duplicate
  the supported view list.

## Overlap queries

```js
const hits = calendar.getEventOverlaps(
  { start, end },
  { resourceIds = [], includeBackgrounds = false, filter } = {},
);
```

`start`/`end` are `Temporal.ZonedDateTime` values or ISO strings, compared by
absolute instant over half-open `[start, end)` ranges; an empty or inverted
range yields `[]`. Civil boundaries (`Temporal.PlainDate` or `YYYY-MM-DD`
strings) are accepted too and project to their local midnights in the
calendar time zone, which is how an all-day event and a timed booking on the
same day meet:

```js
// Every all-day/weekend blocker touching the civil day.
const hits = calendar.getEventOverlaps({ start: "2026-09-03", end: "2026-09-04" });
```

`resourceIds = []` means no resource filter; a non-empty
list keeps only entries belonging to those resources, except resource-less
backgrounds, which are global context and match any list. Results follow
paint order (events in state order, then backgrounds in state order).
`filter(entry)` narrows further without the application reading class arrays
itself: `entry = { kind: "event" | "background", event?, background? }`.

```js
// "Is there an unavailability here?" without touching classNames:
const blocked = calendar.getEventOverlaps(
  { start, end },
  {
    resourceIds: [resourceId],
    includeBackgrounds: true,
    filter: ({ kind, background }) => kind === "background" && background.classNames.includes("sc-blocked"),
  },
);
```

Overlapping simultaneous events are an application policy, not a core
option: the core always lays out simultaneous events side by side (see
`layoutEvents`), and the application allows, refuses or caps overlaps by
combining `getEventOverlaps` with synchronous `preventDefault()` on
`calendar:select` / `calendar:eventmove` / `calendar:eventresize`.

## Range context

```js
const context = calendar.getRangeContext({ start, end, resourceId });
```

The single definition of "context" in the core: what a `{ start, end }`
range touches, over canonical state.

```js
{
  events: { overlapping: [...] },
  backgrounds: { overlapping: [...], covering: [...] },
}
```

`overlapping` is a plain intersection by absolute instant over half-open
`[start, end)` ranges; `covering` backgrounds fully wrap the range. Bounds
accept the same values as the overlap queries (zoned, ISO, civil). A
nullish `resourceId` means no filter; otherwise only entries of that
resource are kept, except resource-less backgrounds, which are global
context. Geometry only: when several backgrounds cover the same range, the
core never picks one — priority stays application-side.

Interaction intents attach snapshots produced by this primitive to their
`detail.context`: `calendar:select`, `calendar:eventmove`,
`calendar:eventresize` and `calendar:externaldrop`. For move/resize the
snapshot describes canonical state at dispatch time, which is the
optimistic post-mutation state — so the mutated event may appear in
`context.events.overlapping`. For `externaldrop` the context covers the
range the ghost previewed and validated: `[time, time + duration)` for
timed drops, the civil day for lane drops.

## Interaction policy

```js
calendar.configure({
  interactionPolicy({ action, event, target, context, now }) {
    if (target.end <= now) return "Past";
    return true;
  },
});
```

Policy applies to every user-originated calendar interaction, regardless
of input modality: pointer drag/resize/select, keyboard move/resize,
external drops and selection. Programmatic mutation APIs
(`moveEvent`/`resizeEvent`/`addEvent`/`updateEvent`/`removeEvent`) remain
authoritative and never consult the policy — realtime and server paths
stay unblocked, and application-owned menus (delete, cancel) enforce
their own permissions.

- `action` is `select`, `move`, `resize` or `external`. `select` and
  `external` carry no existing event (`event: null`); `external`
  describes the placement interaction without pretending to know what
  the opaque payload means.
- `event` is the acted-on event, or `null`.
- `target` is the proposed placement: `{ start, end, date, time,
  resourceId, allDay }`. `start`/`end` are the full proposed range
  (zoned for timed, civil for all-day); `time` is the proposed start as
  an instant, `null` for all-day.
- `context` is the canonical range context of the proposed range (see
  above); `now` is the moment the decision is taken.
- Return `true` (or nothing) to allow, `false` to refuse quietly, or a
  reason string to refuse with feedback. Strictly synchronous: server
  validation stays in the commit/revert path.

The policy gates before a gesture (no resize handle, no drag or
selection start — a refused keyboard operation announces its reason when
it has one) and re-validates the destination only when the snapped
target changes, painting the existing invalid ghost and `data-reason`.
A refused drop commits nothing and dispatches nothing. A refused month
day-cell selection likewise dispatches no `calendar:select`. For external
drops the chain is structural validity, then the global policy, then the
source-specific `validate` — the first refusal wins. Without a
configured policy nothing changes.

The same evaluation is available to the application, so a menu, a button
or a preflight can ask the question a gesture would ask instead of
re-implementing the rule:

```js
const { ok, reason } = calendar.checkInteraction({
  action: "move",           // "select" | "move" | "resize" | "external"
  event: calendar.getEventById(id),   // or null
  start, end, resourceId, allDay,
});
```

It resolves the range context, takes a fresh `now`, calls the configured
policy and normalizes the answer to `{ ok, reason }`; with no policy
configured it answers `{ ok: true, reason: null }`. It is a question, not
a gate: the mutation APIs stay authoritative and consult nothing.

## Mutations / realtime adapters

```js
calendar.getEventById(id)
calendar.addEvent(event)
calendar.updateEvent(event)
calendar.removeEvent(id)
```

Synchronous mutations are already coalesced into the next animation-frame render; there is no render-batching API.

Non-pointer equivalents of the drag and resize interactions. They run the same optimistic commit (event, `revert()`, synchronous `preventDefault()` handling) and return the optimistic event, or `null` when rejected immediately:

```js
calendar.moveEvent(id, { start, end, resourceId })
calendar.resizeEvent(id, { start, end })
```

`resizeEvent()` accepts timed and all-day events. Timed bounds are zoned;
all-day bounds are civil and must still cover at least one day. Programmatic
mutations never consult `interactionPolicy`, exactly like `moveEvent()`. An
inverted or empty all-day range returns `null` without publishing optimistic
state.

The server/application remains source of truth. Applications may attach an opaque `extendedProps.revision` to reconcile optimistic updates with realtime echoes.

`updateEvent(event)` **merges** the payload over the stored event: a key the
payload omits keeps its previous value, while a key it provides — including an
explicit `null` or `undefined` — replaces or clears it. So a partial echo that
only carries `title` leaves `resourceId`, `editable`, `classNames`,
`extendedProps` and the rest untouched, and a server echo that removes a lock
(`editable: null`) or a resource (`resourceId: null`) is reflected. `allDay`
is honored whenever the key is present, so `allDay: undefined` clears a civil
event back to timed; `start`/`end` fall back to the stored event when absent or
`undefined`. A partial payload therefore needs no range, and a payload that
changes `allDay` must carry matching `start`/`end`. Metadata objects are
replaced when supplied, not deep-merged; clearing `classNames` or
`extendedProps` normalizes to `[]` or `{}`. Required boundaries cannot be
cleared, and an invalid update leaves existing state intact. An unknown id
still requires a complete event and adds it. `moveEvent(id, { resourceId:
null })` detaches an event from its resource the same way; omitting
`resourceId` keeps it. An inverted range (`end` before `start`) is refused:
`normalizeEvent` throws for `addEvent`/`updateEvent`, and `moveEvent`/
`resizeEvent` return `null` without publishing optimistic state.

## External placement (drag from application-owned sources)

An application can turn any element into a drag source whose drop the
calendar resolves to a grid/lane anchor (USE_CASES §12 — dragging a sidebar
workbench item onto the grid):

```js
calendar.addExternalDrop(el, payload, {
  duration,   // preview length in minutes (timed slots)
  allDay,     // force the all-day lane
  title,      // preview label
  validate,   // (target) => boolean | reason-string | null
});
calendar.removeExternalDrop(el);
```

Rules:

- `payload` is opaque: the calendar never reads it, only carries it through
  `calendar:externaldrop`;
- while dragging over the grid the core draws a ghost with the real
  duration and marks it `cv-invalid` (+ `data-reason`) when the target is
  structurally refused (out of the grid, outside `slotMin`/`slotMax`,
  `droppable: false`) or refused by the application's `validate`;
- a timed source enters the all-day lane only when the lane is actually
  exposed under the pointer; a source declared with `allDay: true` keeps its
  ghost in the rendered lane whenever one exists, even over the timed grid of
  a day, because the drop is still civil. When the lane is not rendered, the
  target day column is highlighted instead of receiving a lane ghost, and
  that highlight carries `cv-invalid` plus `data-reason` when the target is
  refused. A sticky header or an area outside the day columns is never a
  valid target;
- the core never computes overlaps for you: `validate` runs on your
  calendar's own state via `calendar.getEventOverlaps(target)`;
- the drop dispatches `calendar:externaldrop` with only the anchor; a
  non-validatable target suppresses the drop silently;
- mouse drags use Pointer Events with capture and one preview update per
  animation frame; native HTML5 drag events also remain supported;
- the ghost is reused and validation runs on snapped-target or calendar
  state changes, then runs fresh on drop. Changes only to application-owned
  policy state are picked up at the next target change or drop;
- Escape, pointer cancellation, lost capture, source removal and calendar
  disconnect cancel placement. A drag suppresses the residual source click;
- the registration is configuration-like and survives a reconnect, but the
  listeners are attached only while the calendar is connected. Disconnecting
  restores the source element's previous `draggable` state; discarding the
  source or its registration permanently is `removeExternalDrop(el)`;
- touch/keyboard use the paste path installed by the application (e.g. the
  move workbench pastes the armed item). `nativeEvent` is the originating
  `PointerEvent` for mouse placement or `DragEvent` for native HTML5 DnD.

## DOM events

Calendar events have `bubbles: true` and `composed: true`. Intents an
application can refuse also have `cancelable: true`. Navigation, loading,
source errors and rendering events are observations.

Namespaced working names:

- `calendar:viewchange`
- `calendar:datechange`
- `calendar:loading`
- `calendar:loaderror`
- `calendar:render`
- `calendar:eventclick`
- `calendar:eventcontextmenu`
- `calendar:moreclick`
- `calendar:select`
- `calendar:eventmove`
- `calendar:eventresize`
- `calendar:externaldrop`

`calendar:externaldrop` is the placement intent of an application-owned drag
source (external placement, see below): `cancelable`, `bubbles`, `composed`.

```js
detail: {
  payload,              // opaque to the calendar
  date,                 // winner civil date (PlainDate)
  time,                 // ZonedDateTime when timed; absent for all-day
  resourceId,           // target resource, or null
  allDay,               // true when dropped on the all-day lane
  context,              // range context of the previewed range (see above)
  nativeEvent,
}
```

The core delivers the anchor and never interprets `payload`; the application
decides what "place this here" means (create, move, batch offset…) through
its own `getEventOverlaps()`/`moveEvent()` path. `preventDefault()` on the
dispatch signals "refused", though a busy application may equally ignore
targets before reading them.

`calendar:loading` brackets every async source run with `detail.loading`, alongside the `aria-busy` attribute the element already sets. Only the newest request settles the state, so an aborted or superseded run never reports `false` while a newer one is still in flight:

```js
calendar.addEventListener("calendar:loading", (event) => {
  spinner.hidden = !event.detail.loading;
});
```

`calendar:render` fires once the rendered subtree exists and the render's internal post-insertion work (focus restoration, announcements and aging timers) has settled, with `detail: { view, dates, resources, partial }`. It is a notification for reading rendered state and installing delegated application behavior; content changes belong to the content hooks. Listeners that mutate state simply queue the next frame, like any other mutation. `partial` is `true` when the renderer reconciled the existing subtree in place (`updateEvent()` in time grids or month) and `false` for a full rebuild. Because a partial render keeps existing nodes, applications must not infer lifecycle from node replacement: hook-owned content may survive, and renderer-owned structure is private either way.

A full render replaces the grid subtree. A time-grid render triggered only by `updateEvent()` reconciles timed segments in place: unchanged events keep their node, and that node keeps its position, custom content and focus, while its geometry and neighbor magnetism are refreshed. The changed event gets a fresh node and fresh handlers. The shell (scroller, headers, all-day lane, now indicator, external placement) stays mounted. A structural all-day change, `addEvent()`/`removeEvent()`, a refetch, a navigation or a view change still rebuilds the subtree. When focus was inside an event node, the calendar restores it to the same rendered segment (event id + date + resource) after a rebuild, and preserves `scrollTop`/`scrollLeft`; focus outside the calendar is never stolen. Replacing the node under an active pointer gesture cancels that gesture, removes its mirror/ghost, and commits nothing. An in-place update of another event does not interrupt the gesture: its layout edges are refreshed and cached validation is re-evaluated against the new state. Applications that need transactional gestures should not trigger a structural render mid-drag.

`calendar:moreclick` reports that a month day has more events than `monthEventLimit` allows, with `detail: { date, events, hidden, nativeEvent }`. The core only carries the intent: whether that opens a popover, switches to the day view, or raises the chip limit is an application decision. The `+n more` control is a real button, so pointer and keyboard activation behave alike, and it does not fall through to the day cell's `calendar:select`.

`dispatchEvent()` is synchronous: `preventDefault()` must be called synchronously during dispatch. `detail.revert()` is idempotent and may be called later, after an `await`.

A deferred `revert()` addresses its event by id and only undoes the exact
canonical object write it created. Canonical event objects are immutable by
contract: every newer write — a move, a resize, `updateEvent()` (including a
realtime echo), collection replacement or a refetch — creates a fresh object,
and a revert itself creates another fresh object. A stale call is therefore a
no-op instead of resurrecting stale state, landing on another event, or
overwriting a newer write that happens to reproduce the same range (the
A → B → C → B sequence). Mutating objects returned by the calendar is not a
supported way to bypass that invariant.

`calendar:eventmove` / `calendar:eventresize` are optimistic reversible mutations:

```js
detail: {
  event,
  previous: { start, end, resourceId },
  current: { start, end, resourceId },
  context,              // post-commit snapshot: the event may overlap itself
  nativeEvent,
  revert,
}
```

```js
calendar.addEventListener("calendar:eventmove", async (event) => {
  try {
    await save(event.detail.current);
  } catch {
    event.detail.revert();
  }
});
```

Calling `preventDefault()` synchronously rejects the operation immediately; the core then reverts automatically.

`calendar:eventcontextmenu` carries a context intent from right-click or press-and-hold:

```js
detail: {
  event, // null on empty slots
  date,
  time, // slot-snapped wall time, empty slots only
  resourceId,
  clientX,
  clientY,
  nativeEvent,
}
```

The core never suppresses the native menu; the application calls `preventDefault()` on the native event when it handles the intent.

Keyboard operation follows the pointer contract: arrows move focus between events, `Shift` + arrows move the focused event (time/day, same resource), `Alt` + arrows resize it (`Up`/`Down` start edge, `Left`/`Right` end edge, for timed and all-day alike; an all-day resize never drops below one day). Cross-resource moves stay a command operation (`moveEvent` with `resourceId`). Committed key operations refocus the event and announce `title, date, start to end` through a polite live region; view/date changes announce `view, date` the same way.

`calendar:select` is an intention with no mutated event, so it carries no `revert()`:

```js
detail: {
  start,
  end,
  resourceId,
  allDay,               // true for the month day cell (civil bounds)
  context,              // range context of the selected range (see above)
  nativeEvent,
}
```

Time-grid selection is timed: `start`/`end` are zoned instants and `allDay`
is `false`. The month day cell is a whole civil day with no time geometry, so
its selection is all-day: `start`/`end` are `Temporal.PlainDate` and `allDay`
is `true`, matching the all-day model rather than a 24-hour timed range.

## DOM contract

The element uses Light DOM, but Light DOM is not shared ownership. Generated
nodes remain the renderer's private projection of canonical state. A small
set of attributes is public for reading and delegated application behavior:

| Contract item | Status |
| --- | --- |
| `data-event-id` on rendered event segments | public, read-only |
| `data-date` on day cells/columns/groups | public, read-only |
| `data-resource-id` on resource headers/columns | public, read-only |
| `data-temporal-state` on rendered event segments | public, read-only |
| `data-revealed` on a highlighted event segment | public, read-only |
| `data-focus-key` | private |
| `.cv-*` classes | styling hooks only, not behavioral API |
| node structure, ordering and parentage | private |

These attributes are guaranteed only on the node categories listed above;
their absence from another node is not a bug. Reading them for delegation is
supported:

```js
calendar.addEventListener("pointerover", (event) => {
  const node = event.target.closest("[data-event-id]");
  if (!node) return;
  const item = calendar.getEventById(node.dataset.eventId);
  // Render the application-owned tooltip.
});
```

Changing event geometry, moving nodes, replacing cells or depending on the
exact child structure is unsupported: a later render may replace or reconcile
that subtree. Use content hooks for owned content, public mutation methods
for state, and `calendar:render` for reading or delegated integration.

## Renderers

Hooks return `Node | string | null`. Hook output is appended inside a core-owned accessible wrapper (for example a focusable event button), so custom content never removes the accessible name or activation behavior. Strings are treated as text.

```js
eventContent({ event, date, resource, temporalState, view, surface, element }) {
  if (surface === "month") return event.title;
  const node = document.createElement("span");
  node.textContent = event.title;
  return node;
}
```

Hooks: `eventContent`, `dayHeaderContent`, `resourceHeaderContent`, `resourceGroupContent`, `cornerContent`, `slotLabelContent`, `moreLinkContent`, `backgroundContent`. Every hook receives `view`, the configured calendar view. `eventContent` also receives `surface`, the concrete place where the event segment is rendered:

| `view` | possible event `surface` |
| --- | --- |
| `day`, `threeDays`, `week` | `timeGrid`, `allDay` |
| `resourceDay`, `resourceThreeDays` | `timeGrid`, `allDay` |
| `month` | `month` |
| `list` | `list` |

`view` answers which representation is active; `surface` answers which part
of that representation is painting this event. A rolling `dayCount` does not
create another view name. Do not add further hooks before a use case requires them. Do not add `innerHTML`/`allowHtml` configuration.

When a time-grid or month render is triggered only by `updateEvent()`,
unchanged event nodes keep their existing DOM and custom content while they
stay visible and their temporal state stays the same. A changed event gets a
fresh node, so its handlers read current data. Use `configure()` to refresh
hooks that also depend on application state.

Every rendered event node carries `data-temporal-state="past|current|future"`, derived from its canonical range against the render's `now` (`end <= now` is past, `start <= now < end` is current). `eventContent` receives the same value as `info.temporalState`. The fact ages live without refetch: the render arms a single one-shot timer to the next visible start/end boundary, which triggers the next render. The core never derives `editable`/`movable`/`resizable` from it; policy stays application-side. Style the fact from the application with plain attribute selectors (`[data-temporal-state="past"]`); the core ships no temporal styling.

`slotLabelContent({ time, minutes, element })` renders one time axis label; `time` is a `Temporal.PlainTime` inside the day and `minutes` its offset from midnight. At the exclusive end of day (`minutes >= 1440`, a `24:00` slot-max) `time` is `null`: the closing boundary has no representable clock time, and it is never reported as `00:00` (the start of the same grid) or constrained to `23:00`. `minutes` stays authoritative there; the fallback label renders the legacy `24:00` edge. `moreLinkContent({ date, events, hidden, element })` renders the month `+n more` button, where `events` is the day's full list and `hidden` the count that did not fit.

`cornerContent({ corner, resources, dates, view, element })` fills the top-left corner cells of resource views. It runs once with `corner: "group"` when a real group row is rendered and once with `corner: "resource"` for the resource row; `resources` and `dates` are in rendered column order. Returning `null` leaves the corner empty and decorative (`aria-hidden="true"`); returning text or a node removes that marker so the label is exposed to assistive technology. Solo, month and list views have no corner cells and never call it.

`listBackgrounds` is `false` by default. `true` lists every background as an inert list row; a predicate `(background) => boolean` lists only the ranges it returns `true` for, without touching the shared `backgrounds` collection the grids paint (opening hours can stay paint while blocked ranges become rows).

`backgroundContent({ background, date, start, end, allDay, element })` renders one list background row, once per civil day the range overlaps. `start`/`end` are that day's portion as `ZonedDateTime` (clipped to the day, `end` at the next midnight when the range continues), `null` for all-day ranges. A background carries no title and no meaning in the core, so the default text is only its span on that day (`08:00–12:00`, `22:00–24:00`, or `labels.allDaySlotLabel` when it fills the day); return a Node or a string to say what the range means, read from `classNames` or `extendedProps`.

During the repeated autumn hour, default background text uses the same start-anchor plus elapsed-duration fallback as grid geometry when wall-clock bounds do not increase (`02:30+02:00 → 02:15+01:00` displays `02:30–03:15`). Hook `start`/`end` retain their real offsets and instant order. This list-only hook receives neither `temporalState` nor a resolved `resource`; applications can use the canonical `background.start`/`background.end` and `background.resourceId` for those concerns. Grid backgrounds have no content hook.

Every hook receives the `element` it fills, which is how an application attaches its own attributes, classes or listeners without a separate `didMount` hook and without a post-render pass:

```js
eventContent({ event, element }) {
  element.dataset.kind = event.extendedProps.kind;
  return event.title;
}
```

Applications that need behavior no hook owns — a whole-column delegated tooltip, for instance — read the public attributes and install delegated listeners from `calendar:render` instead of mutating renderer-owned nodes.

## Zero-duration timed events

Timed events with equal start and end instants are accepted and retained in
canonical state (`events`, `getEventById`, mutations and source results).
Their half-open range is empty: time grids produce no segment and month/list
do not render a chip or row. No artificial duration or minimum marker is
added. Applications that need a visible event must supply a positive duration.
All-day events must cover at least one civil day and reject empty ranges.

## Live current-time marker

Time grids update `.cv-now` on each minute boundary using the configured
IANA time zone, including after midnight and DST changes. A marker exists
only in today's rendered columns and inside the half-open visible slot range.
Resource grids show it in every matching resource column. The update changes
only marker nodes and geometry: event content hooks, source fetching, focus,
scroll and active pointer gestures are preserved. This is presentation-only,
including when the calendar is read-only. Timers are replaced on navigation
or rendering and cancelled on disconnect; reconnecting starts a fresh timer.
Background tabs may throttle timers; the next callback reads the current
instant rather than accumulating missed ticks.
