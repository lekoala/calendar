# Migrating 0.5 → 0.6

0.6 tightens the public contract around one data publication path, immutable
canonical objects and documented integration seams. Most consumers can adopt
it incrementally; two removals/compile-time changes need attention.

## 1. Prefer one combined source

New integrations should use `source` instead of splitting one coherent
response across `eventSource`, `backgroundSource` and a resource side
channel:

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
call `refetchEvents()` when those criteria change.

Keep the meaning of `resourceIds` explicit. It is the list of resources
rendered when the request starts, so do not forward it blindly to an endpoint
that also returns the resource collection: a narrowed response would become
the next request's constraint. Forward it when selection is application-owned
and stable (typically when the source returns only events/backgrounds), or
use separate application-owned criteria when the source dynamically discovers
resources.

The legacy `eventSource`/`backgroundSource` pair remains supported for truly
separate endpoints, but cannot be combined with `source`. Because
`configure()` merges options, replacing existing legacy sources requires
clearing them explicitly:

```js
calendar.configure({ source, eventSource: undefined, backgroundSource: undefined });
```

For direct snapshots, `setData({ events, backgrounds, resources })` uses the
same atomic publication path synchronously.

## 2. Canonical objects are read-only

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

## 3. `batch()` is removed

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

## 4. Use `view`/`surface` instead of DOM-shape detection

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

## 5. Treat generated DOM as renderer-owned

The documented `data-*` attributes remain public read-only integration seams:
`data-event-id`, `data-date`, `data-resource-id`, `data-temporal-state` and
`data-revealed`, each on the node categories documented in the API. Node
structure, parentage, geometry and private focus keys are not API.

Delegated reads such as tooltips remain supported. Directly moving nodes,
changing event geometry or replacing cells was never a supported mutation
path and is now explicitly outside the contract. Use content hooks for
content, public mutation methods for state and `calendar:render` for reading
or delegated integration.

## 6. `calendar:render` is a completion notification

`calendar:render` now fires after internal post-insertion work (focus
restoration, announcements and aging timers) has settled. This makes it a
completion notification rather than a hook inside the renderer's own cleanup.
Listeners that only read state need no change. Listeners that depended on
running before internal post-render work should use the specific public API
for that state instead.

## 7. Optional adoption: shared navigation helpers

`dates` now exposes `getViewRange()`, `getVisibleDates()` and `stepAnchor()`
beside the existing mini-calendar helpers. External navigators and parallel
implementations can reuse them instead of duplicating hidden-day,
exclusive-end and rolling-view rules. JSON conformance fixtures live in
`test/fixtures/date-navigation.json`.

See [API](API.md), [Architecture](ARCHITECTURE.md) and
[Recipes](RECIPES.md).
