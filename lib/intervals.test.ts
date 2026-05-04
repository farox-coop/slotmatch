import { DateTime, Interval } from "luxon";
import { describe, expect, it } from "vitest";
import {
  cellCoveredByIntervals,
  cellStartsToIntervals,
  intervalsToLuxon,
  parseUtcIntervals,
} from "./intervals";
import { GRID_STEP_MINUTES } from "./grid";

describe("parseUtcIntervals", () => {
  it("returns empty for non-arrays", () => {
    expect(parseUtcIntervals(null)).toEqual([]);
    expect(parseUtcIntervals({})).toEqual([]);
  });

  it("keeps valid { start, end } pairs", () => {
    expect(
      parseUtcIntervals([
        { start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T11:00:00.000Z" },
        { foo: 1 },
      ]),
    ).toEqual([{ start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T11:00:00.000Z" }]);
  });
});

describe("intervalsToLuxon", () => {
  it("drops invalid or non-positive ranges", () => {
    const ivs = intervalsToLuxon([
      { start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T11:00:00.000Z" },
      { start: "not-a-date", end: "2024-06-01T11:00:00.000Z" },
      { start: "2024-06-01T12:00:00.000Z", end: "2024-06-01T12:00:00.000Z" },
      { start: "2024-06-01T13:00:00.000Z", end: "2024-06-01T12:00:00.000Z" },
    ]);
    expect(ivs).toHaveLength(1);
    expect(ivs[0].start?.toUTC().toISO()).toBe("2024-06-01T10:00:00.000Z");
  });
});

describe("cellStartsToIntervals", () => {
  it("merges consecutive grid steps into one interval", () => {
    const stepMs = GRID_STEP_MINUTES * 60_000;
    const a = new Date(Date.UTC(2024, 5, 1, 10, 0, 0)).toISOString();
    const b = new Date(Date.UTC(2024, 5, 1, 10, 0, 0) + stepMs).toISOString();
    const c = new Date(Date.UTC(2024, 5, 1, 10, 0, 0) + 2 * stepMs).toISOString();
    expect(cellStartsToIntervals([c, a, b])).toEqual([
      { start: a, end: new Date(Date.UTC(2024, 5, 1, 10, 0, 0) + 3 * stepMs).toISOString() },
    ]);
  });

  it("splits gaps into separate intervals", () => {
    const stepMs = GRID_STEP_MINUTES * 60_000;
    const t0 = Date.UTC(2024, 5, 1, 10, 0, 0);
    const s0 = new Date(t0).toISOString();
    const s1 = new Date(t0 + stepMs).toISOString();
    const s2 = new Date(t0 + 3 * stepMs).toISOString();
    expect(cellStartsToIntervals([s0, s1, s2])).toEqual([
      { start: s0, end: new Date(t0 + 2 * stepMs).toISOString() },
      { start: s2, end: new Date(t0 + 4 * stepMs).toISOString() },
    ]);
  });

  it("uses the configured slot duration when merging starts", () => {
    const t0 = Date.UTC(2024, 5, 1, 9, 0, 0);
    const s0 = new Date(t0).toISOString();
    const s1 = new Date(t0 + 60 * 60_000).toISOString();
    expect(cellStartsToIntervals([s0, s1], 60)).toEqual([
      { start: s0, end: new Date(t0 + 2 * 60 * 60_000).toISOString() },
    ]);
  });
});

describe("cellCoveredByIntervals", () => {
  it("is true when a single interval fully covers the cell", () => {
    const iv = Interval.fromDateTimes(
      DateTime.fromISO("2024-06-01T10:00:00.000Z", { zone: "utc" }),
      DateTime.fromISO("2024-06-01T12:00:00.000Z", { zone: "utc" }),
    );
    expect(
      cellCoveredByIntervals(
        "2024-06-01T10:30:00.000Z",
        "2024-06-01T11:00:00.000Z",
        [iv],
      ),
    ).toBe(true);
  });

  it("is false when the cell extends past interval end", () => {
    const iv = Interval.fromDateTimes(
      DateTime.fromISO("2024-06-01T10:00:00.000Z", { zone: "utc" }),
      DateTime.fromISO("2024-06-01T10:45:00.000Z", { zone: "utc" }),
    );
    expect(
      cellCoveredByIntervals(
        "2024-06-01T10:30:00.000Z",
        "2024-06-01T11:00:00.000Z",
        [iv],
      ),
    ).toBe(false);
  });
});
