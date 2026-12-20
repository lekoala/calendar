# Views and density

## Date derivation

Two families, and the difference is deliberate.

**Week-anchored views** derive the civil week containing the anchor date. `view="week"` with `date="2026-09-03"` (a Thursday) renders Monday 31 August to Sunday 6 September. The anchor property is not rewritten: it still reads `2026-09-03`, so an application can keep showing which day the user actually picked. `firstDay` moves the week start.

**Rolling views** (`day`, `threeDays`, `resourceDay`, `resourceThreeDays`, `list`) start at the anchor date and take their day count from there. `threeDays` means the anchor plus the two following days. `configure({ dayCount })` overrides the count without a new view name — `view: "day"` plus `dayCount: 4` is a four-day window, `view: "list"` plus `dayCount: 30` a thirty-day list — while `threeDays`/`resourceThreeDays` remain presets for `3`. `week` and `month` ignore `dayCount`: a week stays the civil week containing the anchor.

`hiddenDays` acts differently on each, for the same reason:

- a week is a fixed civil unit, so hidden days are removed from it: hiding Sunday leaves six columns;
- a rolling range is a count of visible days, so it is filled with visible days: `threeDays` with the weekend hidden still shows three usable days, spanning five calendar days, and `dayCount: 5` with Sunday hidden shows five usable days over six civil days.

`prev()` and `next()` follow. Month steps by calendar months and week-anchored views by whole weeks, both keeping the anchor weekday. Rolling views step by their own effective count of visible days (`dayCount` option, else the preset) rather than by a fixed number of calendar days, so two consecutive ranges never overlap or skip a working day, and the anchor never lands on a hidden day.

Hidden days shrink what is rendered, never what a source is asked for. `getVisibleRange()` spans from the first to the last rendered day, and the month range still covers whole weeks: asking a source for a day that is not rendered is harmless, asking for too little is not.

## Solo views

`timeGrid` is the primary renderer for one agenda/resource context.

Expected configurations:

- 1 day;
- 2/3 days;
- week/workweek.

A solo view should use the full horizontal space for dates and should not render an unnecessary resource header.

## Resource views

`resourceTimeGrid` adds a resource dimension.

Primary cases:

```text
2–3 resources × 2–3 days
```

and:

```text
several resources × 1 day
```

The renderer should technically handle more, but the library docs should encourage useful display choices rather than market unlimited simultaneous resources. Columns keep a minimum width and the view scrolls horizontally; the core never hides resources or days automatically to fit the grid.

### Column derivation

Columns derive from the view name, never from the resource count:

```js
isResourceView(view)
  ? getResourceColumns(resources, dates) // resource -> dates order
  : getTimeGridColumns(dates)            // one column per date
```

A solo `timeGrid` with resources in state still renders date-only columns; a `resourceTimeGrid` with zero resources renders an explicit empty state, never a silent solo fallback.

### Grouped headers

Resource views render up to three header rows, from top to bottom:

```text
Suite (spans its room columns)        | Hall (spans its room columns)
Room A         | Room B               | Room C
Mon | Tue | Wed | Mon | Tue | Wed    | Mon | Tue | Wed
```

- `resourceGroupContent({ group, resources, element })` runs once per non-empty group; `resourceHeaderContent({ resource, dates, element })` once per resource; `dayHeaderContent({ date, resource, element })` once per column.
- `cornerContent({ corner, resources, dates, view, element })` fills the matching top-left corner (`"group"` or `"resource"`); solo views have no corner cells and skip it.
- Groups order the columns: `resourceGroups` array order wins, `resources` order holds inside a group. Resources with a missing/unknown `groupId` trail ungrouped with no group header, and a group without members renders no row.
- Solo views render the day row only.

### Geometry seams

The axis strip and the sticky header rows are authored CSS custom properties, not hard-coded geometry:

- `--calendar-axis-size` (default `3.5rem`) — the time-axis track the column list repeats after; the renderer names the same variable in its grid template, and the sticky axis/corner cells take their width from it;
- `--calendar-sticky-top` (default `0px`) — added to every sticky time-grid, month and list header offset. Set it to the height of a sticky application bar when `scroll: "page"` lets the viewport own scrolling, so group, resource and day rows pin below that bar instead of underneath it. Leave it at `0px` in the default internal mode: a non-zero value lifts the sticky rows inside the calendar scroller and leaves content visibly scrolling above them.
- `--calendar-resource-row-size` (default `3rem`) sets the minimum resource header height.
- `--calendar-group-row-size` (defaults to the resource row size) sets the minimum group header height.

Sticky offsets follow the rendered row heights, including borders and any extra height from custom header content.

Overriding one variable moves the whole coupled set; an application compressing the header rows re-points nothing itself.

### Page-owned scrolling

`configure({ scroll: "page" })` removes the calendar's inner scrollport so long schedules flow in the document: the resource, group, day, month-weekday and list-day headers stick to the nearest ancestor scrollport (or the viewport), offset by `--calendar-sticky-top`. `scrollToTime()` and timed reveal move that same owner and subtract the resolved sticky offset, so a requested time or revealed event lands below the pinned header stack rather than underneath it; pointer autoscroll also follows that owner. Horizontal overflow must be carried by the same ancestor as vertical scrolling: a wrapper that declares only `overflow-x: auto` computes `overflow-y: auto` as well, becomes the sticky/scroll owner, and stops the headers from pinning to the viewport. A body that is itself the scroll container (`html { overflow: hidden }` with a scrolling `body`) is treated as the owner; plain document scrolling still uses the window. The default `"internal"` mode is unchanged: the calendar keeps its own `70vh` scroller.

### Unassigned events and global backgrounds

The two predicates are intentionally asymmetric — do not unify them:

- an event belongs to exactly one column. An event without `resourceId` is visible in solo views and hidden in resource views (duplicating it would suggest N events while the model holds one);
- a background without `resourceId` is global context and applies to every column. Targeted backgrounds render only in their resource's columns.

### Temporal slicing

Multi-day ranges are sliced and clipped per visible day (`sliceTimedEventForDay`), so `Mon 22:00 → Tue 02:00` renders as `Mon 22:00 → slotMax` and `slotMin → Tue 02:00` where the slot range overlaps. Slices with no positive visible duration render nothing. Geometry uses wall-clock minutes in `calendar.timeZone`, including across DST transitions.

Overlapping timed events share horizontal space within their day/resource column. Placement follows start time, then input order for equal starts. Changing only an event's end does not reorder equal-start peers; changing the overlap group can still change their widths or placement. This rule applies to both solo and resource time grids.

During the repeated autumn hour, a positive instant range whose wall-clock end is at or before its start stays visible: its slice starts at the local start time and extends by its elapsed duration, then clips to the visible slots. For example, `02:45+02:00 → 02:15+01:00` paints `02:45 → 03:15`, and `02:30+02:00 → 02:30+01:00` paints `02:30 → 03:30`. This fallback applies equally to events and backgrounds; canonical boundaries and overlap queries retain the original instants. Other slices retain wall-clock geometry.

### The all-day lane

Timed events live in the day columns; `allDay` events and backgrounds live in a lane that mirrors the **same column tracks** and sits between the sticky day headers and the scrolling time bodies. `allDaySlot` (default `true`) shows the lane whenever an all-day event or background is visible in range; an empty lane takes no space.

Rules:

- a bar spans its civil days (`[start, end)` exclusive) inside **one resource block only** — it never crosses into the neighbouring room;
- same-room bars stack into rows (`layoutDaySegments`); different rooms freely share a row;
- solo views stack all all-day bars against each other in the single block, regardless of resource assignment;
- an all-day background paints the full-height tint of its span, split into separate contiguous segments per resource;
- interactions: native button activation (`calendar:eventclick`), context menu / long-press, day-snapped pointer drag across days and resources, `Shift`+arrows day moves, and day-edge resize through pointer handles or `Alt`+arrows — all through the same optimistic commit as timed events. Only a true visible edge exposes a handle: a bar clipped by the visible window or by hidden days can move but not resize that invisible edge;
- a bar cut by the rendered range keeps a square corner plus an inset chevron on that side (`cv-continues-before` / `cv-continues-after`), so a clipped bar never reads as a range that starts or ends there. The cue follows the rendered segment rather than the scrollport, it is decided from the civil day just outside the segment, so a bar cut by a hidden weekday reports the same way, and it is mirrored in a right-to-left flow;
- an all-day range must cover at least one civil day (`end > start`), including through `resizeEvent()`; dragging an edge clamps instead of committing zero days. Hidden days count in the civil duration, and an end over a visible Friday is the exclusive Saturday even when Saturday is not rendered;
- creating inside the lane and timed↔all-day conversion remain deferred;
- all-day events are civil `Temporal.PlainDate`; month and list keep rendering them as their usual per-day chips/rows, and `allDaySlot: false` only hides them from time grids.

## Density guidance

The practical pressure is roughly:

```text
visible resources × visible days × event density
```

Example column counts:

- 2 resources × 3 days = 6 columns;
- 6 resources × 1 day = 6 columns;
- 6 resources × 3 days = 18 columns;
- 6 resources × 7 days = 42 columns.

At some point the UX, not rendering speed, becomes the first problem.

The core should allow horizontal scrolling and author-defined minimum column sizes. It should not hide resources/events automatically without an explicit policy.

### Responsive guidance

Narrow viewports change density, never semantics: below 640 px the default column minimum shrinks (`--calendar-column-min: 7.5rem`, still author-overridable) and the grid keeps scrolling horizontally. Applications should prefer `day` / `resourceDay` on phones and keep 3-day views for larger screens; safe-area and shell chrome remain host concerns. Touch targets follow the event geometry (slot heights), with resize handles kept at least 0.65 rem tall; precise Multitouch gestures beyond press-and-hold are out of scope.

## Month

`monthEventOrder(a, b)` optionally orders chips before `monthEventLimit` is
applied; ties fall back to the start instant and then source order. DOM/Tab
order and the more-button payload use the same order. This is presentation
across all resources, with no effect on time-grid geometry or list order.


Month is a summary-oriented day grid over the anchor date's calendar month, not a time grid. It answers "what happens in September" without forcing a giant resource matrix.

- Weeks run Monday → Sunday (ISO); the grid shows full weeks, so leading/trailing days of adjacent months are visible but dimmed (`cv-outside`).
- Each day cell shows the day number, up to `monthEventLimit` event chips (default 3), then a `+n more` indicator. No spanning bars: a multi-day event repeats one chip per overlapped civil day and is omitted from days it does not overlap (an event ending exactly at midnight does not appear on the next day).
- Chips carry the event title (or `eventContent` output) with a full `describeEvent` accessible name. Background ranges are not rendered in month cells.
- Month is solo: events from all resources appear; resource columns are never built. `dayHeaderContent` is not used; the weekday row uses the `locale` option (`weekday: short`, runtime default when unset).
- An empty day-cell click dispatches `calendar:select` for that civil day (`00:00 → next 00:00` in `calendar.timeZone`, `resourceId: null`). Event chips are buttons: Tab reaches them, Enter/Space fires `calendar:eventclick`. There is no arrow-key model, drag, resize or range-select in month cells.
- `prev`/`next` step whole calendar months, preserving the anchor day-of-month where possible (`Temporal` constrains overflows, e.g. Jan 31 → Feb 28).

## List

List is a minimal generic renderer over the same visible event state: a rolling window of visible days from the anchor date (7 by default, `dayCount` to change it, hidden days skipped like every rolling view), each a day group with its events in chronological order. Rich operational lists belong to the consumer.

- Row order within a day: all-day rows first, then timed rows by the start of their portion of that day (a range that began the day before sorts at midnight, not at its original start), backgrounds before events on an equal start, then input order.

- Day groups use `dayHeaderContent` (falling back to the localized day header, as in time grids); days without events show a muted `No events` row (`labels.noEvents`) after any background rows.
- A multi-day event repeats under every civil day it overlaps, same rule as month.
- Events are buttons sharing the `eventContent` hook and the `describeEvent` accessible name; Enter/Space fires `calendar:eventclick`. No drag/resize/select.
- Like month, list is solo: it never builds resource columns. The hook receives `resource: null`; applications resolve `event.resourceId` against their own data.
- `listBackgrounds` (default `false`; `true`, or a predicate choosing which ranges) adds background ranges as inert rows (`cv-list-background`, `data-background-id`, plus the range's `classNames`) in the same order. They are plain elements, not buttons: no tabindex, no listener, no `calendar:*` event. A range repeats under every civil day it overlaps, clipped to that day. Like events, backgrounds are not filtered by resource here: list shows what it is given, and scoping is the source's job (`resourceIds`) or the predicate's. A day holding only backgrounds still shows `No events`. Content comes from `backgroundContent` (see API).
- Default background spans use the grid's repeated-hour projection: `02:30+02:00 → 02:15+01:00` reads `02:30–03:15`, while hooks retain the canonical clipped instants. A range ending at the first instant of a civil day does not create a row on that day, even when midnight is skipped. Default event text retains the original event start time, independently of the clipped start used for row ordering.

## View switching

Switching views preserves the anchor date, reusable event data and vertical scroll position where the newly rendered scroller allows it; the visible range is recomputed, so sources are refetched for the new range (`start/end/resourceIds/signal` as always). There is no range cache by design — see data docs. Horizontal scroll is intentionally not contractual across representations.

Concretely: `timeGrid ↔ resourceTimeGrid ↔ month ↔ list` never rebuilds application-owned toolbar/sidebar state and never requires re-selecting resources.

All-day pointer moves use the civil dates of the grabbed and destination columns. Moving across resources on the same date preserves the date; hidden weekdays count toward the civil displacement. Grabbing a continuation preserves its offset from the event start.
