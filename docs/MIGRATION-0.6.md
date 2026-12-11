# Migrating 0.5 → 0.6

0.6 tightens the public contract around one data publication path, immutable
canonical objects and documented integration seams. Most consumers can adopt
it incrementally; the removed legacy source options, `refetch()` rename and
`batch()` removal, plus the read-only compile-time change, need attention.

## 1. Move every data load to `source`

`eventSource` and `backgroundSource` are removed. Use `source` for one
coherent response instead of splitting it across separate callbacks and a
resource side channel:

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

Every property is optional. An absent property leaves that collection
untouched; a present array replaces it; a present `null`, `undefined` or
non-array is a load error. All present collections normalize before any of
them publishes. Resources returned by the source do not re-enter the source
that produced them: capture application filter criteria in the callback and
call `refetch()` when those criteria change.

Keep the meaning of `resourceIds` explicit. It is the list of resources
rendered when the request starts, so do not forward it blindly to an endpoint
that also returns the resource collection: a narrowed response would become
the next request's constraint. Forward it when selection is application-owned
and stable (typically when the source returns only events/backgrounds), or
use separate application-owned criteria when the source dynamically discovers
resources.

A former event-only callback usually moves mechanically:

```js
calendar.configure({
  source: async (query) => ({ events: await fetchEvents(query) }),
});
```

Truly separate endpoints are composed inside the same callback. Omit a
collection when the endpoint does not own it, so direct application mutations
of that collection still survive the refetch:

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

Passing `eventSource` or `backgroundSource` to `configure()` now throws
instead of being ignored; remove those keys rather than clearing them. The
query type is named `SourceQuery` (previously `EventSourceQuery`).

For direct snapshots, `setData({ events, backgrounds, resources })` uses the
same atomic publication path synchronously.

## 2. Call `refetch()`

`refetchEvents()` is renamed `refetch()` because one source can now publish
events, backgrounds and resources. Replace the method name; there is no
permanent alias:

```js
await calendar.refetch();
```

Cancellation, stale-response rejection and preservation of omitted collections
are unchanged.

## 3. Canonical objects are read-only

Objects returned by `calendar.events`, `getEventById()`, hooks and event
payloads are read-only by contract, including their `classNames` and
`extendedProps` containers. The generated TypeScript types now reflect that.
Replace object mutation:

```js
// unsupported
calendar.events[0].title = "New title";
```

with a supported write:

```js
calendar.updateEvent({ id: "event-1", title: "New title" });
```

Every write creates a fresh canonical object, including optimistic reverts.
This is now part of the contract: object identity identifies a write.

## 4. `batch()` is removed

`batch(callback)` only suppressed render scheduling inside a synchronous
callback. Rendering was already coalesced by `requestAnimationFrame`, so the
API added a counter without adding atomicity or a useful rendering guarantee.
Remove the wrapper and call the same mutations directly:

```js
calendar.addEvent(event);
calendar.resources = resources;
```

The callback was synchronous-only; no asynchronous transaction semantics are
lost.

## 5. Use `view`/`surface` instead of DOM-shape detection

Content hooks now receive `view`, and `eventContent` also receives `surface`:

```js
calendar.configure({
  eventContent({ event, view, surface }) {
    if (surface === "month") return event.title;
    return renderDetailedEvent(event);
  },
});
```

`view` is the configured representation (`week`, `resourceDay`, …);
`surface` is where this segment is painted (`timeGrid`, `allDay`, `month`,
`list`). Applications that inferred the context from internal classes or the
shape of the DOM should move to these fields.

## 6. Treat generated DOM as renderer-owned

The documented `data-*` attributes remain public read-only integration seams:
`data-event-id`, `data-date`, `data-resource-id`, `data-temporal-state` and
`data-revealed`, each on the node categories documented in the API. Node
structure, parentage, geometry and private focus keys are not API.

Delegated reads such as tooltips remain supported. Directly moving nodes,
changing event geometry or replacing cells was never a supported mutation
path and is now explicitly outside the contract. Use content hooks for
content, public mutation methods for state and `calendar:render` for reading
or delegated integration.

## 7. `calendar:render` is a completion notification

`calendar:render` now fires after internal post-insertion work (focus
restoration, announcements and aging timers) has settled. This makes it a
completion notification rather than a hook inside the renderer's own cleanup.
Listeners that only read state need no change. Listeners that depended on
running before internal post-render work should use the specific public API
for that state instead.

## 8. Optional adoption: shared navigation helpers

`dates` now exposes `getViewRange()`, `getVisibleDates()` and `stepAnchor()`
beside the existing mini-calendar helpers, plus `getDayCount()` and the view
classification helpers (`isKnownView()`, `isResourceView()`, `isMonthView()`,
`isWeekAnchoredView()`). External navigators and parallel implementations can
reuse them instead of duplicating hidden-day, exclusive-end, rolling-view and
view-list rules. The DOM-free `@lekoala/calendar/dates` subpath makes the same
object usable in server JavaScript; the package root still re-exports it for
browser consumers. JSON conformance fixtures live in
`test/fixtures/date-navigation.json`.

See [API](API.md), [Architecture](ARCHITECTURE.md) and
[Recipes](RECIPES.md).
