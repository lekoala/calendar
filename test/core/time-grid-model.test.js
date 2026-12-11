import assert from "node:assert/strict";
import test from "node:test";
import { Temporal } from "temporal-polyfill";
import { normalizeBackground, normalizeEvent, normalizeResource } from "../../src/core/model.js";
import { getResourceColumns } from "../../src/core/resources.js";
import { deriveTimedColumns } from "../../src/core/time-grid-model.js";

test("timed column models clip ranges and lay out only the events applicable to the column", () => {
  const date = Temporal.PlainDate.from("2026-09-03");
  const options = { timeZone: "UTC", slotMin: 540, slotMax: 720, pxPerMinute: 2 };
  const start = "2026-09-03T08:30:00Z[UTC]";
  const end = "2026-09-03T10:00:00Z[UTC]";
  const events = [
    normalizeEvent({ id: "a", resourceId: "a", start, end }),
    normalizeEvent({ id: "b", resourceId: "b", start, end }),
    normalizeEvent({ id: "all-day", allDay: true, start: "2026-09-03", end: "2026-09-04" }),
  ];
  const backgrounds = [
    normalizeBackground({ id: "global", start, end }),
    normalizeBackground({ id: "only-b", resourceId: "b", start, end }),
  ];
  const [solo] = deriveTimedColumns([{ date, resource: null }], events, backgrounds, options);
  assert.deepEqual(
    solo.events.map(({ event, width }) => [event.id, width]),
    [
      ["a", 0.5],
      ["b", 0.5],
    ],
  );
  const [column] = deriveTimedColumns(
    [{ date, resource: normalizeResource({ id: "a" }) }],
    events,
    backgrounds,
    options,
  );
  assert.deepEqual(
    column.events.map(({ event, start, end, width }) => [event.id, start, end, width]),
    [["a", 540, 600, 1]],
  );
  assert.deepEqual(
    column.backgrounds.map(({ background, geometry }) => [background.id, geometry]),
    [["global", { top: 0, height: 120 }]],
  );
});

test("batched timed columns distribute ranges by resource and date in input order", () => {
  const dates = [Temporal.PlainDate.from("2026-09-07"), Temporal.PlainDate.from("2026-09-08")];
  const resources = [normalizeResource({ id: "a" }), normalizeResource({ id: "b" })];
  const columns = getResourceColumns(resources, dates);
  const options = { timeZone: "Europe/Brussels", slotMin: 0, slotMax: 1440, pxPerMinute: 1 };
  const events = [
    normalizeEvent({
      id: "a-first",
      resourceId: "a",
      start: "2026-09-07T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-07T10:00:00+02:00[Europe/Brussels]",
    }),
    normalizeEvent({
      id: "b-first",
      resourceId: "b",
      start: "2026-09-07T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-07T10:00:00+02:00[Europe/Brussels]",
    }),
    normalizeEvent({
      id: "a-overnight",
      resourceId: "a",
      start: "2026-09-07T22:00:00+02:00[Europe/Brussels]",
      end: "2026-09-08T09:00:00+02:00[Europe/Brussels]",
    }),
    normalizeEvent({
      id: "unassigned",
      start: "2026-09-07T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-07T10:00:00+02:00[Europe/Brussels]",
    }),
    normalizeEvent({
      id: "outside",
      resourceId: "a",
      start: "2026-09-01T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-01T10:00:00+02:00[Europe/Brussels]",
    }),
    normalizeEvent({
      id: "a-utc",
      resourceId: "a",
      start: "2026-09-07T05:30:00Z[UTC]",
      end: "2026-09-07T06:00:00Z[UTC]",
    }),
  ];
  const backgrounds = [
    normalizeBackground({
      id: "global",
      start: "2026-09-07T08:00:00+02:00[Europe/Brussels]",
      end: "2026-09-07T18:00:00+02:00[Europe/Brussels]",
    }),
    normalizeBackground({
      id: "only-b-next-day",
      resourceId: "b",
      start: "2026-09-08T08:00:00+02:00[Europe/Brussels]",
      end: "2026-09-08T12:00:00+02:00[Europe/Brussels]",
    }),
  ];

  const models = deriveTimedColumns(columns, events, backgrounds, options);
  assert.equal(models.length, 4);
  assert.deepEqual(
    models.map((model) => model.events.map(({ event, start, end }) => [event.id, start, end])),
    [
      [
        ["a-first", 540, 600],
        ["a-overnight", 1320, 1440],
        ["a-utc", 450, 480],
      ],
      [["a-overnight", 0, 540]],
      [["b-first", 540, 600]],
      [],
    ],
  );
  assert.deepEqual(
    models.map((model) => model.backgrounds.map(({ background }) => background.id)),
    [["global"], [], ["global"], ["only-b-next-day"]],
  );
});

test("batched timed columns use chronological ISO dates for non-ISO calendar inputs", () => {
  const column = { date: Temporal.PlainDate.from("2026-09-07"), resource: null };
  const events = [
    normalizeEvent({
      id: "hebrew-calendar",
      start: "2026-09-07T09:00:00+02:00[Europe/Brussels][u-ca=hebrew]",
      end: "2026-09-07T10:00:00+02:00[Europe/Brussels][u-ca=hebrew]",
    }),
  ];
  const [model] = deriveTimedColumns([column], events, [], {
    timeZone: "Europe/Brussels",
    slotMin: 0,
    slotMax: 1440,
    pxPerMinute: 1,
  });
  assert.deepEqual(
    model.events.map(({ event, start, end }) => [event.id, start, end]),
    [["hebrew-calendar", 540, 600]],
  );
});

test("batched timed columns keep repeated-hour wall geometry positive", () => {
  const column = {
    date: Temporal.PlainDate.from("2026-10-25"),
    resource: normalizeResource({ id: "a" }),
  };
  const events = [
    normalizeEvent({
      id: "repeated",
      resourceId: "a",
      start: "2026-10-25T02:45:00+02:00[Europe/Brussels]",
      end: "2026-10-25T02:15:00+01:00[Europe/Brussels]",
    }),
  ];
  const [model] = deriveTimedColumns([column], events, [], {
    timeZone: "Europe/Brussels",
    slotMin: 0,
    slotMax: 300,
    pxPerMinute: 1,
  });
  assert.deepEqual(
    model.events.map(({ event, start, end }) => [event.id, start, end]),
    [["repeated", 165, 195]],
  );
});
