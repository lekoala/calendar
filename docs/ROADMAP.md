# Roadmap

The milestones below are the construction trace of the project: each lists
what landed, in the order it landed. 0.1 is feature-complete for its scope.
Milestones 10–17 are the shipped 0.2 trace, driven by the use cases in
`docs/USE_CASES.md` (§8, §14–§19); the deferred and candidate lists at the
bottom are revisit-only-with-a-use-case entries.

## 0.1 — released

Shipped in 0.1:

- **Core** — Temporal data model (events, resources, background ranges);
  solo and resource time grids, month and list views; range-scoped async
  sources with abort/stale guards; optimistic move/resize with `revert()`;
  hover, range selection, drag, resize and autoscroll; a full keyboard
  model; accessibility (live region, reduced motion, forced colors);
  overlap queries; civil `dates` helpers.
- **All-day lane** — explicit `allDay` events/backgrounds on strict civil
  `Temporal.PlainDate` boundaries (half-open end); a lane mirroring the
  time-grid columns in solo and resource views, per-resource stacking,
  click/context-menu/day-drag/Shift-arrows moves; `allDaySlot` toggles the
  lane; civil overlap queries; DST by consecutive civil midnights. Day-edge
  resize, lane creation and timed↔all-day conversion remain deferred.
- **External placement** — `addExternalDrop(el, payload, { duration, allDay,
  title, validate })` / `removeExternalDrop`; a real-duration ghost with
  structural validity plus application policy (`validate` returns a reason);
  `calendar:externaldrop` delivers only the anchor (`{ payload, date, time?,
  resourceId, allDay }`), never the payload's meaning. The move workbench
  (§12) consumes it with `getEventOverlaps()` and `moveEvent()`. HTML5 DnD
  desktop path; touch/keyboard use paste-on-the-armed-item.
- **Drag-out parking** — an internal event drag released outside every
  column dispatches `calendar:eventdropout` (`{ eventId, event, nativeEvent }`),
  so the app can feed its workbench with the "drag out of the calendar"
  gesture; "park from the menu/Cut" remains the deterministic path.
- **Distribution** — pure ESM entries (no registration side effect), opt-in
  `define`, classic IIFE + minified twin, zero-config standalone build, CSS,
  generated `dist/types` and `custom-elements.json`; `sync`/`verify` gates.
- **Consumers** — the showcase application shell and the client sync
  contract (`docs/SYNC_CONTRACT.md`, `demo/sync-adapter.js`).

Deliberately deferred (revisit only with a concrete use case):

- keyed DOM reconciliation for add/remove/refetch and list — time-grid
  `updateEvent()` renders already preserve unchanged timed segments; month
  preserves unchanged chips;
- further consolidation of selection gestures into the pointer primitive;
- density policies per view: slot-row policy, `datesAboveResources`;
- source-range caching.

## Milestone 0 — skeleton (this zip)

- project/docs/testing scaffold, Temporal date helpers, Light-DOM element
  with explicit registration, basic `timeGrid`/`resourceTimeGrid` columns,
  minimal geometry, incremental mutation API, source contract scaffold,
  unit + browser smoke tests.

Exit condition: a coherent starting point.

## Milestone 1 — canonical model + solo TimeGrid

- event/background/resource normalization; Temporal parsing contract;
  `prev/next/today`; slot grid + now indicator; keyed event rendering;
  stable scroll; custom event renderer; click/keyboard activation; async
  source lifecycle.

## Milestone 2 — overlap layout + hover/select

- real overlap algorithm; hit testing; hover preview; click and drag range
  selection + ghost; snap rules; cancellable selection.

## Milestone 3 — event drag/resize

- Pointer Events state machine; drag within/across days; resize start+end;
  mirror/ghost; autoscroll; read-only/`selectable`/`droppable`/`movable`/
  `resizable`; optimistic commit/revert contract.

## Milestone 4 — resourceTimeGrid

- resource/date column derivation; `resource → dates` headers; resource-aware
  slicing and hit testing; cross-resource drag; capability enforcement.
  Acceptance fixtures 1×7, 2×3, 6×1, 6×3, 12×1.

## Milestone 5 — mobile + accessibility hardening

- touch long-press; responsive density guidance; keyboard navigation and
  data-changing keys; reduced motion / forced colors;
  Chromium/Firefox/WebKit matrix.

## Milestone 6 — month + list

- month and list renderers over the same state, shared `eventContent` hook,
  view switching without forcing resource matrices.

## Milestone 7 — package/release engineering

- dist classic builds + CSS, `.d.ts`, `custom-elements.json`, `sync`,
  generated-drift gate, package tarball contract, dist demo, CI browser
  matrix.

## Milestone 8 — contract gaps (0.x)

- `calendar:loading` / `calendar:render` signals; `classNames` in all
  renderers; `+n more` as a real button (`calendar:moreclick`,
  `moreLinkContent`); `slotLabelInterval` / `slotLabelContent`;
  `firstDay` / `hiddenDays`; `week` anchored on the civil week; options
  travel through `configure()`.

## Milestone 9 — read surface, snapping, day bounds, sharing

- `getEventOverlaps` (plus `queryOverlaps` / `rangesOverlap`) over
  canonical state, `filter` included;
- neighbor snapping (`findSnapTarget`) for drag, resize and selection;
- `slotMin` / `slotMax` day bounds; background content and stacking;
  start-only events;
- the shareable cut/copy/paste workflow (application clipboard on
  `getEventById` / `moveEvent` / `addEvent`, `getEventOverlaps` as paste
  validation).

0.2 adds **operational scheduling seams** over the existing rendering and
interaction engines. Milestones may add small pure helpers and decision
hooks; they must not introduce a new interaction engine, clock service,
query subsystem, resource tree, source cache, or reconciliation strategy.
Existing structural debt (keyed DOM reconciliation, the consolidated pointer
engine, source-range caching) remains independent refactor work. Each
milestone carries a **lean guardrail** to re-evaluate at implementation
time: if the work needs more than the guardrail allows, stop and re-scope.

The 0.2 trace is ordered so every milestone consumes the primitive of the
previous one instead of inventing its own seam, in three blocks:

| Block                | Milestones            | Purpose                                              |
| -------------------- | --------------------- | ---------------------------------------------------- |
| Lifecycle            | M10 + M11             | state, focus and now survive re-renders correctly    |
| Interaction context  | M12 + M13 + M14 + M15 | where we act, in what context, if it is allowed, then reveal/preview |
| Scheduling surface   | M16                   | multi-resource workday actually usable               |
| View duration        | M17                   | arbitrary rolling windows without new view names     |

## Milestone 10 — render seams (shipped)

- a single private `#afterRender(callback)` lifecycle primitive executed
  once the pending render has inserted its subtree, drained on
  `disconnectedCallback`; focus and announcement work land on it instead of
  nesting `requestAnimationFrame`;
- `#announce` and `#refocusEvent` collapse their two-frame dance onto that
  seam (the `.cv-status` live region already survives `replaceChildren`); a
  separate cancellable announce frame where a11y timing demands it;
- `docs/API.md`: `prev()`, `next()`, `today()`, `scrollToTime()` leave
  "Planned" — already implemented and browser-tested; `revealEvent` was
  the only future entry until Milestone 14 shipped it.

Lean guardrail: `afterRender` is a private **lifecycle primitive, not a
generic scheduler** — no retries, promises or priorities. Pure refactor,
net reduction in lines; announce timing is at most one cancellable frame. No
new machinery.

## Milestone 11 — temporal state + one-shot aging (shipped)

- rendered event nodes carry `data-temporal-state="past|current|future"`
  and content hooks receive `info.temporalState`, derived from
  `end <= now`, `start <= now < end`, `now < start` via a pure
  `temporalState(start, end, now)` helper;
- the fact ages live: the render schedules **one** `setTimeout` to the next
  visible `start`/`end` boundary, fires `queueRender()`, and the next render
  recomputes the following boundary; the timer is cancelled/replaced on every
  render, on `disconnectedCallback`, and on refetch/navigation;
- the core never derives `editable`/`movable`/`resizable` from the fact;
  policy stays application-side (retroactive edit, lock-after-start,
  lock-after-close). Use case §14.

Lean guardrail: one pure helper + one render-derived, one-shot timer. No
global clock, no periodic tick, no observable "now service" — `now` is
whatever the render already computes. If implementing this needs a
timer-driven recompute subsystem, the milestone is oversized.

## Milestone 12 — range context (shipped)

- public primitive `getRangeContext({ start, end, resourceId })`:
  `{ events: { overlapping: [...] }, backgrounds: { overlapping: [...],
  covering: [...] } }` — `covering` fully wraps the range, `overlapping` is
  a plain intersection;
- one definition of "context", consumed everywhere: `calendar:select` /
  `eventmove` / `eventresize` / `externaldrop` deliver `detail.context`,
  and Milestones 13 and 15 read the same shape through the same primitive;
- geometry only: the core never picks "the" background — interpreting
  schedule vs blocker stays application-side. Use case §16.

Lean guardrail: small pure helpers in the overlap module; context is computed
at dispatch/commit time in `calendar-view.js` and attached to existing
detail payloads — never recomputed per `pointermove`. Live feedback during a
gesture reuses this primitive only when the logically snapped target changes
(Milestone 13).

## Milestone 13 — dynamic interaction policy (shipped)

- `configure({ interactionPolicy({ action, event, target, context, now }) })`
  → `true | false | reason`, `action ∈ move | resize | select | external`; strictly
  synchronous — server validation stays in the existing commit/revert path;
- gates before the gesture (no resize handle, no drag start) and validates
  the destination **when the snapped target changes** (existing hit/snap run
  first, then resolve context and evaluate once) with the existing
  invalid-ghost/`data-reason` visuals;
- one evaluation path shared with `addExternalDrop`'s `validate`;
- interaction is a permission: `moveEvent`/`resizeEvent`/`removeEvent`
  stay authoritative, so realtime/server removal of locked or past items is
  not blocked. Use case §15.

Lean guardrail: M13 may add policy calls to existing interaction paths. It
MUST NOT change pointer ownership, gesture state machines, hit testing or
commit mechanics, and must not import an `eventConstraint`/`businessHours`
taxonomy. One decision seam evaluated in `calendar-view.js` (`now` cached
per render), thin checks at the gesture entry points.

## Milestone 14 — reveal (shipped)

- `revealEvent(id, { focus = false, highlight = true }) → boolean` —
  in-range reveal: never navigates, never reloads; true when the event is
  in canonical state, its date is rendered and the reveal is scheduled,
  false on an unknown id or out-of-range date. A month event behind
  `+n more` can therefore stay hidden without making the result false — no
  refusal taxonomy;
- `reveal({ eventId, date, start, focus, highlight }) → Promise<boolean>` —
  out-of-range reveal for search results: `eventId` required (range-only
  navigation stays `gotoDate()`), `date || start` required, no `resourceId`
  (the shell owns resource selection; `data-event-id` + `inline: nearest`
  reach the column). `gotoDate()` is awaitable and returns the single load
  it triggered, so `reveal()` never fires a second one; a concurrent
  navigation winning meanwhile resolves false;
- view-agnostic: precise `scrollToTime` first in time grids, then
  `scrollIntoView({ block: "nearest", inline: "nearest" })` in every view;
  temporary `.cv-reveal` + `data-revealed` highlight cleared after ~2 s or
  sooner by re-render; success announces even with `focus: false`. Use
  case §8.

Lean guardrail: composes existing pieces only (`gotoDate`, async
`refetch()`, `scrollToTime()`, `afterRender`). No load-tracking
subsystem, no retry logic.

## Milestone 15 — previewRange (shipped)

- `previewRange({ start, end, resourceId })` + `clearPreview()` — evidence
  for application-proposed ranges while no calendar gesture runs, timed
  ranges only (`void`; server slot proposals); `pointer-events: none`,
  `aria-hidden`, never a dispatch source, never a policy check;
- the preview is a **render state, not a synthetic drag**: private state in
  `calendar-view.js`, the renderer reads `host.getPreview()`, painted with
  the same slice/geometry primitives as events (one overlay per touched
  column, `slotMin`/`slotMax` clipping included). Resource scoping follows
  `eventBelongsToColumn`: solo accepts any range, resource views need an
  exact `resourceId`.
- **first consumer is the showcase's keyboard placement**: the empty-slot
  `lastSlot` target was invisible after the menu closed; the preview now
  shows what `Ctrl+V` would create for the armed item/clipboard, and clears
  on navigation, resource change, disarm and commit. Pairing with reveal
  stays the future navigate → preview → confirm path for server proposals.
  Use case §17.

Lean guardrail: shares the host-seam shape with external drop but stays a
read-only render overlay reusing existing geometry helpers. If it needs its
own layout math or a lifecycle distinct from render state, stop and
re-scope. Met: no new layout math, no renderer awareness in other views,
one state slot and one seam (`getPreview()`).

## Milestone 16 — resource grouping, one level (shipped)

- `calendar.resourceGroups = [{ id, title }]` plus `resource.groupId`; a
  group-header row above `resourceHeaderContent`; array order defines group
  order, the `resources` array defines order within a group, and resources
  with a missing/unknown `groupId` trail in an ungrouped block with no
  header — the first declaration of a group id wins, so a resource is never
  rendered twice;
- `resourceGroupContent({ group, resources, element })` joins the
  content-hook family;
- grouping is a visual derivation in the time-grid only: `calendar.resources`
  keeps its application order, group filtering stays application-side over
  `resourceIds`, and hit testing/slicing follow the reordered columns
  exactly like headers do;
- presence is honest: a real `.cv-group-row` (`.cv-group-row ~ .cv-grid`)
  drives the sticky offsets, so `resourceGroups` configured with no matching
  resource reserves no header space and a solo view is not affected;
- an architectural test keeps the one-level contract: `parentId`/children
  payloads are inert by lack of hierarchy mechanics, not by name blacklist.
  Use case §18.

Lean guardrail: hard one-level limit, met. `groupResources()` is a single
pure helper, the renderer derives `sections`/`orderedResources` once, and no
interaction, store or source code changed. If nesting, collapse or tree-grid
requirements appear, that is the signal to stop and re-scope, not to extend
the milestone.

## Milestone 17 — view duration (`dayCount`) (shipped)

- `configure({ dayCount })` overrides the visible-day count of rolling
  views (`day`, `threeDays`, `resourceDay`, `resourceThreeDays`, `list`);
  `threeDays`/`resourceThreeDays` stay public presets for `3`, and
  `view: "day"` plus `dayCount: 4` is the custom four-day window — no new
  view names in 0.x;
- the view table is metadata, not a day count: `VIEW_DEFS` pairs each view
  with its `range` (`rolling` | `week` | `month`) and, for rolling views,
  its `defaultDayCount`. `getDayCount(view, options)` yields the effective
  count or `null` outside rolling views, so no future code reads a `7` off
  `week` as if it were a length;
- settled semantics, answering the former open questions: `week` +
  `dayCount` is ignored (a week stays the civil week containing the anchor,
  then drops hidden days); rolling `next()`/`prev()` page by the effective
  visible count; with `hiddenDays`, `dayCount` means visible days, so the
  civil span stretches; sources receive the enveloping civil range from
  `getViewRange`, never `anchor + dayCount`. Use case §19 (duration half).

Lean guardrail: one option through `#dateOptions()`, one helper
(`getDayCount`), same derivation for render, navigation and sources. No
`dateIncrement` paging mode, no per-view durations map.

Civil-duration semantics (`duration`) were considered but intentionally left
out of 0.x; `dayCount` covers the scheduling use case of a guaranteed
number of visible days.

## 0.3 exit conditions

Cross-cutting, tests only (zero net core surface): the concurrency matrix
over the existing `revision`/`mutationId`/`revert()` contract — pending →
commit, pending → revert, pending → superseded move, pending → ABA
(A → B → C → B), realtime echo during a pending commit, 409-style conflict,
no stale render. Use case §19.

The engine side is covered in `test/browser/basic.spec.js`: a deferred
`revert()` after a removal, after a newer move, after an ABA sequence and
after an echo that confirmed the optimistic placement. `revert()` therefore
matches the *write* it created, not only the range in state — canonical object
identity marks that write, with no public API change.

Application-side reconciliation stays out of the core and is covered by the
sync adapter contract: echo deduplication (`shouldIgnoreEcho`) and the
`409` decision (`decideOnConflict`, converged → reload, diverged → choose)
in `test/sync/sync-adapter.test.js`. Use case §19.

## 0.4

Adoption and interaction completeness, not new views:

- all-day ranges are civil half-open ranges and must cover at least one day;
  empty all-day events and backgrounds are rejected in normalization and in
  the optimistic commit path;
- all-day events resize by day edges through `resizeEvent()`, horizontal
  pointer handles on visible true edges, and `Alt`+arrows. Hidden days count
  in the civil range, one-day minimums clamp, and programmatic resize remains
  policy-free;
- external renders preserve event focus (event id + segment date + resource)
  and scroll, without stealing application focus; a render during a gesture
  cancels it without committing;
- `monthEventOrder` customizes month chip, Tab and more-button payload order;
- `listBackgrounds` opts into inert list background rows, with optional
  `backgroundContent`; list groups put all-day rows before timed day slices;
- current-time markers advance every minute and cross civil midnight without
  replacing event nodes, cancelling gestures or reloading sources;
- adoption material: `docs/RECIPES.md`, `docs/FRAMEWORKS.md`, showcase
  prominence, the updated FullCalendar comparison guide and
  `docs/MIGRATION-0.4.md` for existing consumers.

Deferred again, with no version commitment: empty all-day lane selection,
month multi-day spanning bars, timed↔all-day conversion, framework packages,
empty-lane configuration, and reconciliation for add/remove/refetch and list.

## Post-0.x candidates (revisit only with a use case)

- optional recurrence adapter;
- framework adapters;
- print/export helpers;
- bulk rescheduling for a resource/date closure: application-owned planning
  first, with a preflight/atomic multi-event mutation considered only after
  the rollback contract is defined;
- custom showcase select theme handling beyond the shipped first attempt
  (`color-scheme: dark` on the theme switch plus explicit token colors on
  `select`/`option`): an accessible custom listbox only if native popup
  rendering stays inconsistent across browsers.

Showcase shell polish landed in 0.x, all application-side (application
chrome, not core work): a room master checkbox with `indeterminate`, a
neutral mini-month state when no resource is active, a policy-threshold
"nearly full" marker and per-day accessible names for the mini-month. With
M15 the keyboard placement target (`lastSlot`) became visible via
`previewRange()`, and it is now cleared on navigation, resource changes,
disarm and commit instead of lingering as a stale `Ctrl+V` destination.

The showcase then took the 0.2 seams it was still ignoring. Its `violation()`
is wired as `interactionPolicy` (M13), so a refused destination is red under
the pointer instead of being accepted, snapped back and explained by a toast;
the commit-time guard stays as the authority for programmatic moves and owns
the asynchronous desk round-trip. The same function reads `detail.context`
(M12) for the two rules that are actually drawn — `backgrounds.overlapping`
for a blocker, `backgrounds.covering` for the extended-desk exemption — so
the refusal names the rectangle under the pointer; the constants remain the
fallback for the days and views that paint no wash. And the cockpit counts
what the core marks `data-temporal-state="current"` (M11), which ages on the
one-shot boundary render with no clock application-side. Still application
choices, still not core work.

Wiring M12 into the refusals exposed a rule the shell had wrong, and the
demo was aligned on the principle rather than the principle on the demo: a
proposal that names a room asks whether *that* room is blocked, while one
that names none — a combined view, a paste with no column — asks whether
*every* room is. The shell answered the second question with a union across
rooms, so a slot two of the three rooms were free for was refused, and the
grid contradicted the availability dot `miniDayState()` had just drawn from
the correct rule. The blocker check is now per-room and scoped to
`activeRooms` (no room selected stays no verdict), a building-wide
(`resourceId: null`) range applies to every room the way `forRoom()` and the
core's own resource-less backgrounds already assumed, and one such closure
joined the fixture: it is the only blocker a combined view can honestly
hatch, so there the drawn rule and the enforced rule are the same rectangle
again. A room-scoped range still has no column of its own in a combined
view, and now refuses nothing there.

M16 landed in the showcase last: the rooms carry a `groupId`, the shell
declares `Main building` / `Annexe`, and `resourceGroupContent` counts each
section from the resources the hook is handed. Grouping stays a declaration
— `calendar.resources` keeps the application's order and the core derives
the sections — so a Tools toggle can drop the declaration and watch every
column fall back into the headerless block with the row reserving no space,
which is the same path an unknown `groupId` takes. The sidebar filter
mirrors the same sections with a per-group master, because filtering by
group is application work: the core is only ever handed fewer
`resourceIds`, and an emptied group's section disappears on its own. The
compressed header rows needed a group-row twin of the sticky-offset
workaround the resource row already had — the same hardcoded-3rem seam
listed as 0.1 debt, not new debt.

Deliberately never planned: virtualization, Gantt, resource
hierarchy/timeline/tree-grid.

## Audited and not ours

- application chrome (toolbars, buttons, icon sets, themes);
- day-grid week/day and resource timeline views beyond the shipped grids;
- event/resource cross-filters (applications choose what they hand the
  core);
- height/slot/column sizing (the surrounding frame owns the box);
- formatting options (already covered by the content hooks).
