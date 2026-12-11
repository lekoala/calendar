# Architecture

## High-level layers

```text
Application
│
├─ toolbar / mini calendar / search / dialogs / status
├─ persistence / websocket / backend adapters
│
└─ <calendar-view>
   │
   ├─ Calendar state
   │  ├─ anchor date
   │  ├─ view
   │  ├─ resources
   │  ├─ events
   │  └─ background ranges
   │
   ├─ Pure core
   │  ├─ Temporal range calculations
   │  ├─ slot geometry
   │  ├─ collision/overlap layout
   │  └─ resource/date column model
   │
   ├─ Renderers
   │  ├─ timeGrid
   │  ├─ resourceTimeGrid
   │  ├─ month (summary day grid, solo)
   │  └─ list (chronological groups, solo)
   │
   └─ Interaction engine
      ├─ hover hit test
      ├─ select
      ├─ drag
      ├─ resize
      ├─ keyboard
      └─ autoscroll
```

## State authority

| State | Authority |
| --- | --- |
| date and view | public element API |
| configuration | `configure()` and documented attributes |
| events, backgrounds, resources | canonical model |
| business persistence | application/server |
| loaded data | newest accepted source response |
| columns, segments and geometry | derivation of the model |
| active drag/resize/selection | interaction session |
| programmatic preview | newest application proposal |
| DOM | renderer-owned projection of the model |

Objects returned by getters, source snapshots and hook/event payloads are
read-only by contract, including their `classNames` and `extendedProps`
containers. Copying the array does not make its objects mutable:
`calendar.events[0].title = "…"` is unsupported. Use `updateEvent()`,
`setData()` or a collection replacement. Every supported write creates a new
canonical object; identity therefore marks one write. Optimistic reverts use
that invariant directly rather than a parallel ticket/clock mechanism.

## Mutation and event contract

Commits are synchronous. The component never suspends a local move or resize
behind server persistence:

```text
user interaction
→ synchronous validation
→ local mutation
→ notification
→ component operation finished

application
→ asynchronous persistence
→ confirmation or revert()
```

Three event families keep that boundary explicit:

| Family | Examples | Contract |
| --- | --- | --- |
| intention | `select`, `eventclick`, `externaldrop` | application decides what happens next |
| optimistic mutation | `eventmove`, `eventresize` | synchronous commit, cancelable dispatch, conditional `revert()` |
| notification | `datechange`, `viewchange`, `render`, `loading` | corresponding state is already stable |

Policy and content callbacks are decision/projection functions, not places
to mutate canonical calendar state.

## Async data and teardown

The source is one callback returning a partial snapshot of `events`,
`backgrounds` and `resources`. Present collections normalize first
and publish atomically; absent collections are untouched. Resources returned
by the source do not invalidate the request that produced them: selection
criteria belong to the application and trigger explicit refetches.

Disconnect means teardown for interaction sessions, timers, observers and
pending post-render work. Configuration, date/view and canonical collections
survive a reconnect; the next connection is a new render session. External
drop registrations are configuration-like and survive too, but their listeners
exist only while the calendar is connected. In-flight source work is canceled.
The current navigation-owned loading model keeps one documented compatibility
exception: a source interrupted by disconnect is restarted on reconnect. That
restart is isolated so it can be removed if navigation and loading become
separate explicit operations.

## Why not a framework renderer?

Nothing in the core scheduling model requires React/Svelte/Vue. A framework can make state reconciliation convenient, but a calendar with a bounded visible set can use explicit state + keyed DOM reconciliation.

The timed grid derives the clipped segments and positions of all rendered
columns in one pass before rendering them. Temporal boundaries are projected
once per range and render, then written directly to their resource/date
columns; no persistent cache or indexed store is involved. One-shot slicing
for previews and list rows composes the same projection primitives, so there
is only one wall-clock/DST slicing implementation. The reproducible model
benchmark is `bun run bench:time-grid`. Pointer and native external placement
share a controller that uses the grid's hit tests.

Month, list and time-grid renderers expose one ownership shape:
`{ fragment, update(state), dispose() }`. The element therefore tracks one
active renderer instead of renderer-specific update and teardown slots.
`update` is the narrow same-structure seam for `updateEvent()`; returning
`false` means the next render rebuilds, which is currently always the case
for list. Month chips and time-grid segments reconcile by canonical identity:
unchanged segments keep their node, custom content and focus, while the
changed event is recreated. The grid shell stays mounted. Structural all-day
changes, add/remove mutations, refetches and navigation still rebuild the
whole view. When a node is replaced, the element restores focus by segment
key; when the node under an active gesture is replaced, the gesture is
disposed explicitly before removal.

Each rendered time-grid column is one record tying its date/resource
coordinate, body element and latest derived model together. Hit testing,
external placement, the now indicator and neighbor snapping all read that
record, so incremental updates refresh the model without parallel column,
body and slice arrays drifting apart.

## View state

Avoid inferring behavior from resource count. The core never switches views based on `resources.length`. Keep explicit concepts:

```js
{
  view: "week",
  date: PlainDate,
  resources: [],
  selectedResourceIds: [],
}
```

Applications may choose a policy such as showing a solo `timeGrid` for one selected resource and a `resourceTimeGrid` for several, but that policy lives outside the core. Switching `timeGrid ↔ resourceTimeGrid` preserves the anchor date, vertical scroll and reusable event data where defined.

## Resource/date columns

A resource grid can normalize columns to:

```js
{
  date: Temporal.PlainDate,
  resource: Resource
}
```

This keeps hit testing and event slicing explicit.

Header presentation in v0.x supports:

```text
resource → dates
```

Keep the `{ date, resource }` column model so the reverse order stays possible later, but expose no public `date → resources` option in v0.x.

## State updates and rendering

Target direction:

1. mutate/replace canonical state;
2. derive visible columns/events/layout;
3. reconcile keyed DOM;
4. overlays update independently during pointer movement;
5. async updates do not rebuild unrelated shell UI.

Pointer-move overlays should not trigger a full calendar render.

## Event identity

`event.id` is stable application identity. Incremental updates and realtime reconciliation key on it.

Do not use DOM identity, array index or start time as event identity.

## Data races

Every async source request gets:

- an `AbortSignal`;
- a unique request identity and a snapshot of the scope that issued it.

Both are needed: not every source respects abort, and a late completion must
not overwrite state belonging to a newer range, zone, source or resource
selection.
