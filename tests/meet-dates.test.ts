import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntil, formatMeetDates, parseMeetStartDate, withComputedDaysLeft } from "../src/lib/meet-dates.ts";

const iso = (d: Date | null) => d?.toISOString().slice(0, 10);

test("parses ISO start dates and older free-text dates", () => {
  assert.equal(iso(parseMeetStartDate("2026-12-29")), "2026-12-29");
  assert.equal(iso(parseMeetStartDate(undefined, "July 18 – 22, 2026")), "2026-07-18");
  assert.equal(iso(parseMeetStartDate(undefined, "15-17 Jan 2027")), "2027-01-15");
  assert.equal(iso(parseMeetStartDate(undefined, "July 2026")), "2026-07-01");
  assert.equal(parseMeetStartDate(undefined, "soon"), null);
});

test("days left is computed, never negative", () => {
  const now = new Date(Date.UTC(2026, 11, 19));
  assert.equal(daysUntil(new Date(Date.UTC(2026, 11, 29)), now), 10);
  assert.equal(daysUntil(new Date(Date.UTC(2026, 6, 1)), now) as number < 0, true);
  assert.equal(withComputedDaysLeft({ dates: "July 2020" }).daysLeft, 0);
});

test("formats a date range", () => {
  assert.equal(formatMeetDates("2026-12-29", "2026-12-31"), "29–31 Dec 2026");
  assert.equal(formatMeetDates("2026-12-29"), "29 Dec 2026");
});
