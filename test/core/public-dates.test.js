import assert from "node:assert/strict";
import test from "node:test";
import { dates } from "../../src/dates.js";

test("public dates object exposes navigation and view classification helpers", () => {
  const anchor = dates.toPlainDate("2026-09-03");
  assert.equal(dates.getDayCount("threeDays"), 3);
  assert.equal(dates.getDayCount("week"), null);
  assert.equal(dates.isKnownView("resourceThreeDays"), true);
  assert.equal(dates.isKnownView("unknown"), false);
  assert.equal(dates.isResourceView("resourceDay"), true);
  assert.equal(dates.isResourceView("day"), false);
  assert.equal(dates.isMonthView("month"), true);
  assert.equal(dates.isMonthView("list"), false);
  assert.equal(dates.isWeekAnchoredView("week"), true);
  assert.equal(dates.isWeekAnchoredView("threeDays"), false);
  assert.equal(dates.getVisibleDates(anchor, "day")[0].toString(), "2026-09-03");
  assert.equal(dates.stepAnchor(anchor, "week", 1).toString(), "2026-09-10");
});
