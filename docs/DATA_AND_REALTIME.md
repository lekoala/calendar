# Data, async sources and realtime

## Visible-window loading

A calendar should request only the useful range/resources:

```js
async ({ start, end, resourceIds, signal }) => ({
  events,
  backgrounds, // optional
  resources,   // optional
})
```

`resourceIds` reflects the resources rendered when the request starts, even in a solo grid (`["resource-a"]`). `[]` means no resource filter. Showing an empty grid when nothing is selected is an application policy. When the response itself returns `resources`, do not forward those derived ids blindly as the next discovery filter; use application-owned selection/filter criteria instead.

The combined `source` publishes its present collections atomically. Legacy
`eventSource`/`backgroundSource` callbacks remain supported for separate
endpoints, but they cannot be configured together with `source`.

## Abort + stale guard

Use both:

1. `AbortController` to cancel obsolete work;
2. a unique request identity plus its source-scope snapshot, so a source that ignores abort cannot overwrite current state.

Test rapid sequences such as:

```text
resource A request (slow)
resource B request (fast) → render B
A completes late           → ignored
```

and:

```text
[A,B] → [A,B,C] → [B,C]
```

## Observable loading state

Every source run brackets itself:

```js
calendar.addEventListener("calendar:loading", (event) => {
  shell.busy = event.detail.loading;
});
```

The element also carries `aria-busy` for the same window. Both settle only on the newest request: an aborted or stale run never reports itself as finished while a newer one is still pending, so a spinner cannot flicker off mid-flight. Errors keep arriving separately on `calendar:loaderror`.

## Cache

Do not build a complex cache before profiling. A simple range/resource key cache may later reduce repeated navigation loads.

Cache must never make stale application state invisible. Provide explicit invalidation/refetch.

## Direct snapshots

Applications that already hold a coherent snapshot can publish it without a
source:

```js
calendar.setData({ events, backgrounds, resources });
```

`setData()` is synchronous and uses the same publication path as a source
result: absent properties stay untouched, present arrays replace their
collections, every present collection normalizes before any state changes,
and an invalid payload throws without a partial write.

## Realtime

Transport is external:

```text
WebSocket / SSE / polling / provider
            ↓
application adapter
            ↓
calendar mutation API
```

Core APIs:

```js
addEvent(event)
updateEvent(event)
removeEvent(id)
refetchEvents()
```

## Optimistic interaction + realtime echo

A common flow:

```text
user drags event
→ optimistic position
→ PUT/PATCH server
→ server emits realtime update
```

The application should be able to attach `revision`/`updatedAt` in `extendedProps` and reconcile its own authoritative payload. The calendar should not invent a domain conflict-resolution strategy.

The client side of that reconciliation (optimistic `PATCH`, `revision`,
`mutationId`, `409` handling, realtime echo deduplication) is specified in
[the sync contract](SYNC_CONTRACT.md).

## Full refetch is valid

Incremental updates are convenience/performance. For broad changes (schedule rules, bulk import, permissions) a full source refetch is an acceptable safe path.

Refetch should preserve viewport/date/scroll and application-owned selection state.

It also preserves the collections it does not own. A combined-source result
replaces only the properties it returns; legacy sources replace only their
own collection. Mutations survive only in collections omitted from the
result. A returned collection replaces its current contents even when the
response was formed before a local `updateEvent()`/`removeEvent()` mutation;
application reconciliation owns any reapplication or conflict handling. A
dynamically returned `resources` collection does not re-enter the source
that produced it: selection criteria belong to the application, which calls
`refetchEvents()` when they change.

Changing the configured source, the time zone, the effective range or
the rendered resource IDs invalidates and aborts pending work, even if
the source ignores its signal. Cancellation without a replacement settles
`aria-busy` and emits `calendar:loading` with `loading: false`, while
retaining current collections. Navigation via `setView()` or `gotoDate()`
reloads as before. After configuring the calendar, assigning resources or
editing attributes directly, call `refetchEvents()` to load the new scope.

Awaiting `refetchEvents()` or a navigation method finishes on cancellation,
even if the source promise keeps running. Late results and errors from that
request are discarded.
