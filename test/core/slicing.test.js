import assert from "node:assert/strict";
import test from "node:test";
import { Temporal } from "temporal-polyfill";
import {
  describeEvent,
  eventOverlapsDate,
  instantRangeOf,
  sliceRangeForDay,
  sliceTimedEventForDay,
  toZonedDateTime,
  wallMinutes,
} from "../../src/core/slicing.js";

const ZONE = "Europe/Brussels";
const SLOT = { timeZone: ZONE, slotMin: 480, slotMax: 1080 };

test("same-day range passes through unclipped", () => {
  assert.deepEqual(
    sliceRangeForDay({
      start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-03T10:00:00+02:00[Europe/Brussels]",
      date: "2026-09-03",
      ...SLOT,
    }),
    { start: 540, end: 600 },
  );
});

test("overnight event is sliced and clipped per day", () => {
  const event = {
    start: "2026-09-07T17:00:00+02:00[Europe/Brussels]",
    end: "2026-09-08T09:00:00+02:00[Europe/Brussels]",
  };
  assert.deepEqual(sliceTimedEventForDay(event, "2026-09-07", SLOT), { start: 1020, end: 1080 });
  assert.deepEqual(sliceTimedEventForDay(event, "2026-09-08", SLOT), { start: 480, end: 540 });
  assert.equal(sliceTimedEventForDay(event, "2026-09-09", SLOT), null);
});

test("event fully outside the slot range returns null", () => {
  const event = {
    start: "2026-09-07T22:00:00+02:00[Europe/Brussels]",
    end: "2026-09-08T02:00:00+02:00[Europe/Brussels]",
  };
  assert.equal(sliceTimedEventForDay(event, "2026-09-07", SLOT), null);
  assert.equal(sliceTimedEventForDay(event, "2026-09-08", SLOT), null);
});

test("range outside the slot range returns null", () => {
  assert.equal(
    sliceRangeForDay({
      start: "2026-09-03T05:00:00+02:00[Europe/Brussels]",
      end: "2026-09-03T06:00:00+02:00[Europe/Brussels]",
      date: "2026-09-03",
      ...SLOT,
    }),
    null,
  );
});

test("partial overlap is clipped to the slot", () => {
  assert.deepEqual(
    sliceRangeForDay({
      start: "2026-09-03T06:00:00+02:00[Europe/Brussels]",
      end: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
      date: "2026-09-03",
      ...SLOT,
    }),
    { start: 480, end: 540 },
  );
});

test("empty or inverted ranges return null", () => {
  assert.equal(
    sliceRangeForDay({
      start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
      end: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
      date: "2026-09-03",
      ...SLOT,
    }),
    null,
  );
});

test("spring-forward weekend keeps wall-clock geometry", () => {
  // 2026-03-29: 02:00 -> 03:00 skip in Europe/Brussels. Saturday is still
  // +01:00, Sunday after the switch is +02:00.
  const event = {
    start: "2026-03-28T22:00:00+01:00[Europe/Brussels]",
    end: "2026-03-29T10:00:00+02:00[Europe/Brussels]",
  };
  assert.deepEqual(sliceTimedEventForDay(event, "2026-03-29", SLOT), { start: 480, end: 600 });
  assert.deepEqual(
    sliceRangeForDay({
      start: "2026-03-29T08:00:00+02:00[Europe/Brussels]",
      end: "2026-03-29T10:00:00+02:00[Europe/Brussels]",
      date: "2026-03-29",
      ...SLOT,
    }),
    { start: 480, end: 600 },
  );
});

test("fall-back weekend keeps wall-clock geometry", () => {
  // 2026-10-25: 03:00 -> 02:00 repeat in Europe/Brussels.
  const event = {
    start: "2026-10-24T22:00:00+02:00[Europe/Brussels]",
    end: "2026-10-25T10:00:00+01:00[Europe/Brussels]",
  };
  assert.deepEqual(sliceTimedEventForDay(event, "2026-10-25", SLOT), { start: 480, end: 600 });
  assert.deepEqual(
    sliceRangeForDay({
      start: "2026-10-25T08:00:00+01:00[Europe/Brussels]",
      end: "2026-10-25T10:00:00+01:00[Europe/Brussels]",
      date: "2026-10-25",
      ...SLOT,
    }),
    { start: 480, end: 600 },
  );
});

test("ambiguous fall-back hour resolves via offset", () => {
  const first = toZonedDateTime("2026-10-25T02:30:00+02:00[Europe/Brussels]", ZONE);
  const second = toZonedDateTime("2026-10-25T02:30:00+01:00[Europe/Brussels]", ZONE);
  assert.notEqual(first.epochMilliseconds, second.epochMilliseconds);
  assert.equal(first.toPlainTime().toString().slice(0, 5), "02:30");
  assert.equal(second.toPlainTime().toString().slice(0, 5), "02:30");
});

test("wallMinutes keeps fractional seconds and repeated-hour offsets", () => {
  const zoned = toZonedDateTime("2026-09-07T10:15:30.123+02:00[Europe/Brussels]", ZONE);
  assert.ok(Math.abs(wallMinutes(zoned) - 615.50205) < 1e-9);
  assert.equal(wallMinutes(toZonedDateTime("2026-10-25T02:30:00+02:00[Europe/Brussels]", ZONE)), 150);
  assert.equal(wallMinutes(toZonedDateTime("2026-10-25T02:30:00+01:00[Europe/Brussels]", ZONE)), 150);
});

test("ZonedDateTime instances are projected into the calendar zone", () => {
  const start = Temporal.ZonedDateTime.from("2026-09-03T09:00:00+02:00[Europe/Brussels]");
  const slice = sliceRangeForDay({ start, end: start.add({ hours: 1 }), date: "2026-09-03", ...SLOT });
  assert.deepEqual(slice, { start: 540, end: 600 });
});

test("describeEvent summarizes same-day events", () => {
  assert.equal(
    describeEvent(
      {
        title: "Workshop",
        start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
        end: "2026-09-03T10:00:00+02:00[Europe/Brussels]",
      },
      ZONE,
    ),
    "Workshop, 2026-09-03, 09:00 to 10:00",
  );
});

test("describeEvent repeats the end date only across days", () => {
  assert.equal(
    describeEvent(
      {
        start: "2026-09-07T17:00:00+02:00[Europe/Brussels]",
        end: "2026-09-08T09:00:00+02:00[Europe/Brussels]",
      },
      ZONE,
    ),
    "Event, 2026-09-07, 17:00 to 2026-09-08, 09:00",
  );
});

test("eventOverlapsDate matches single and multi-day spans", () => {
  const night = {
    start: "2026-09-07T17:00:00+02:00[Europe/Brussels]",
    end: "2026-09-08T09:00:00+02:00[Europe/Brussels]",
  };
  assert.equal(eventOverlapsDate(night, "2026-09-07", ZONE), true);
  assert.equal(eventOverlapsDate(night, "2026-09-08", ZONE), true);
  assert.equal(eventOverlapsDate(night, "2026-09-09", ZONE), false);
  assert.equal(eventOverlapsDate(night, "2026-09-06", ZONE), false);
});

test("eventOverlapsDate excludes a day touched exactly at midnight", () => {
  const evening = {
    start: "2026-09-07T20:00:00+02:00[Europe/Brussels]",
    end: "2026-09-08T00:00:00+02:00[Europe/Brussels]",
  };
  assert.equal(eventOverlapsDate(evening, "2026-09-07", ZONE), true);
  assert.equal(eventOverlapsDate(evening, "2026-09-08", ZONE), false);
});

test("eventOverlapsDate rejects empty ranges", () => {
  const empty = {
    start: "2026-09-07T09:00:00+02:00[Europe/Brussels]",
    end: "2026-09-07T09:00:00+02:00[Europe/Brussels]",
  };
  assert.equal(eventOverlapsDate(empty, "2026-09-07", ZONE), false);
});

test("civil overlap excludes the first instant of a day when midnight is skipped", () => {
  const range = {
    start: "2026-09-05T22:00:00-04:00[America/Santiago]",
    end: "2026-09-06T01:00:00-03:00[America/Santiago]",
  };
  assert.equal(eventOverlapsDate(range, "2026-09-05", "America/Santiago"), true);
  assert.equal(eventOverlapsDate(range, "2026-09-06", "America/Santiago"), false);
  assert.equal(
    eventOverlapsDate(
      { ...range, end: "2026-09-06T01:01:00-03:00[America/Santiago]" },
      "2026-09-06",
      "America/Santiago",
    ),
    true,
  );
});

test("instantRangeOf projects civil dates onto their local midnights", () => {
  const { start, end } = instantRangeOf("2026-09-03", "2026-09-04", ZONE);
  assert.equal(start.toString(), "2026-09-03T00:00:00+02:00[Europe/Brussels]");
  assert.equal(end.toString(), "2026-09-04T00:00:00+02:00[Europe/Brussels]");
});

test("instantRangeOf spans the real DST day, not a fixed 24 hours", () => {
  // Brussels springs forward on 2026-03-29: two consecutive midnights are
  // only 23 hours apart, and fall back on 2026-10-25 for 25 hours. The civil
  // day never stops being "the 29th".
  const spring = instantRangeOf("2026-03-29", "2026-03-30", ZONE);
  assert.equal((spring.end.epochMilliseconds - spring.start.epochMilliseconds) / 3600000, 23);
  const fall = instantRangeOf("2026-10-25", "2026-10-26", ZONE);
  assert.equal((fall.end.epochMilliseconds - fall.start.epochMilliseconds) / 3600000, 25);
});

test("describeEvent names all-day spans in civil terms", () => {
  const day = {
    start: Temporal.PlainDate.from("2026-09-03"),
    end: Temporal.PlainDate.from("2026-09-04"),
  };
  assert.equal(describeEvent({ title: "Comp day", ...day }, ZONE), "Comp day, 2026-09-03, all day");
  const span = {
    start: Temporal.PlainDate.from("2026-09-03"),
    end: Temporal.PlainDate.from("2026-09-06"),
  };
  assert.equal(
    describeEvent({ title: "Offsite", ...span }, ZONE),
    "Offsite, 2026-09-03 to 2026-09-05, all day",
  );
});

test("eventOverlapsDate covers civil half-open spans, end exclusive", () => {
  const range = {
    start: Temporal.PlainDate.from("2026-09-03"),
    end: Temporal.PlainDate.from("2026-09-05"),
  };
  assert.equal(eventOverlapsDate(range, "2026-09-03", ZONE), true);
  assert.equal(eventOverlapsDate(range, "2026-09-04", ZONE), true);
  assert.equal(eventOverlapsDate(range, "2026-09-05", ZONE), false);
  assert.equal(eventOverlapsDate(range, "2026-09-02", ZONE), false);
});

/** @type {Array<[string, string, {start: number, end: number}]>} */
const repeatedHourCases = [
  ["02:45:00+02:00", "02:15:00+01:00", { start: 165, end: 195 }],
  ["02:30:00+02:00", "02:30:00+01:00", { start: 150, end: 210 }],
];
for (const [start, end, expected] of repeatedHourCases) {
  test(`repeated hour ${start} to ${end} retains a positive slice`, () => {
    const input = {
      start: `2026-10-25T${start}[${ZONE}]`,
      end: `2026-10-25T${end}[${ZONE}]`,
      date: "2026-10-25",
      timeZone: ZONE,
      slotMin: 0,
      slotMax: 300,
    };
    assert.deepEqual(sliceRangeForDay(input), expected);
    assert.equal(sliceRangeForDay({ ...input, slotMin: 240 }), null);
    assert.deepEqual(sliceRangeForDay({ ...input, slotMax: 180 }), { start: expected.start, end: 180 });
  });
}
