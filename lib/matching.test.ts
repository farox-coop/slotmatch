import { DateTime, Interval } from "luxon";
import { describe, expect, it } from "vitest";
import { findBestMeetingTimes, findMeetingOptions, intersectAll } from "./matching";

function iv(startIso: string, endIso: string): Interval {
  return Interval.fromDateTimes(
    DateTime.fromISO(startIso, { zone: "utc" }),
    DateTime.fromISO(endIso, { zone: "utc" }),
  );
}

describe("intersectAll", () => {
  it("returns empty when there are no participants", () => {
    expect(intersectAll([])).toEqual([]);
  });

  it("returns the lone participant intervals unchanged", () => {
    const one = [iv("2024-06-01T10:00:00.000Z", "2024-06-01T12:00:00.000Z")];
    const out = intersectAll([one]);
    expect(out).toHaveLength(1);
    expect(out[0].start?.toUTC().toISO()).toBe("2024-06-01T10:00:00.000Z");
    expect(out[0].end?.toUTC().toISO()).toBe("2024-06-01T12:00:00.000Z");
  });

  it("intersects two overlapping windows", () => {
    const a = [iv("2024-06-01T09:00:00.000Z", "2024-06-01T12:00:00.000Z")];
    const b = [iv("2024-06-01T11:00:00.000Z", "2024-06-01T14:00:00.000Z")];
    const out = intersectAll([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0].start?.toUTC().toISO()).toBe("2024-06-01T11:00:00.000Z");
    expect(out[0].end?.toUTC().toISO()).toBe("2024-06-01T12:00:00.000Z");
  });

  it("returns empty when there is no overlap", () => {
    const a = [iv("2024-06-01T09:00:00.000Z", "2024-06-01T10:00:00.000Z")];
    const b = [iv("2024-06-01T11:00:00.000Z", "2024-06-01T12:00:00.000Z")];
    expect(intersectAll([a, b])).toEqual([]);
  });
});

describe("findMeetingOptions", () => {
  it("emits 30-minute stepped starts within overlap", () => {
    const overlap = [iv("2024-06-01T11:00:00.000Z", "2024-06-01T12:30:00.000Z")];
    const opts = findMeetingOptions(overlap, 60, 10);
    expect(opts).toHaveLength(2);
    expect(opts[0]).toEqual({
      start: "2024-06-01T11:00:00.000Z",
      end: "2024-06-01T12:00:00.000Z",
    });
    expect(opts[1]).toEqual({
      start: "2024-06-01T11:30:00.000Z",
      end: "2024-06-01T12:30:00.000Z",
    });
  });

  it("respects limit", () => {
    const overlap = [iv("2024-06-01T00:00:00.000Z", "2024-06-02T00:00:00.000Z")];
    const opts = findMeetingOptions(overlap, 30, 3);
    expect(opts).toHaveLength(3);
  });

  it("can step options by meeting duration", () => {
    const overlap = [iv("2024-06-01T09:00:00.000Z", "2024-06-01T12:00:00.000Z")];
    const opts = findMeetingOptions(overlap, 60, 10, 60);
    expect(opts).toEqual([
      { start: "2024-06-01T09:00:00.000Z", end: "2024-06-01T10:00:00.000Z" },
      { start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T11:00:00.000Z" },
      { start: "2024-06-01T11:00:00.000Z", end: "2024-06-01T12:00:00.000Z" },
    ]);
  });
});

describe("findBestMeetingTimes", () => {
  it("returns empty when any participant has no slots", () => {
    expect(
      findBestMeetingTimes(
        [
          [{ start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T12:00:00.000Z" }],
          [],
        ],
        60,
      ),
    ).toEqual([]);
  });

  it("finds overlap across JSON slot payloads", () => {
    const opts = findBestMeetingTimes(
      [
        [{ start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T12:00:00.000Z" }],
        [{ start: "2024-06-01T11:00:00.000Z", end: "2024-06-01T13:00:00.000Z" }],
      ],
      60,
      5,
    );
    expect(opts).toHaveLength(1);
    expect(opts[0].start).toBe("2024-06-01T11:00:00.000Z");
    expect(opts[0].end).toBe("2024-06-01T12:00:00.000Z");
  });

  it("finds overlap across three JSON slot payloads", () => {
    const opts = findBestMeetingTimes(
      [
        [{ start: "2024-06-01T09:00:00.000Z", end: "2024-06-01T12:00:00.000Z" }],
        [{ start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T13:00:00.000Z" }],
        [{ start: "2024-06-01T11:00:00.000Z", end: "2024-06-01T14:00:00.000Z" }],
      ],
      60,
      5,
    );
    expect(opts).toHaveLength(1);
    expect(opts[0]).toEqual({
      start: "2024-06-01T11:00:00.000Z",
      end: "2024-06-01T12:00:00.000Z",
    });
  });

  it("45-minute meeting: two guests with identical availability yields stepped matches", () => {
    const shared = [
      { start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T12:00:00.000Z" },
    ];
    const opts = findBestMeetingTimes([[...shared], [...shared]], 45, 20);
    expect(opts.length).toBeGreaterThan(0);
    expect(opts).toEqual([
      { start: "2024-06-01T10:00:00.000Z", end: "2024-06-01T10:45:00.000Z" },
      { start: "2024-06-01T10:30:00.000Z", end: "2024-06-01T11:15:00.000Z" },
      { start: "2024-06-01T11:00:00.000Z", end: "2024-06-01T11:45:00.000Z" },
    ]);
    for (const o of opts) {
      const ms =
        Date.parse(o.end) - Date.parse(o.start);
      expect(ms).toBe(45 * 60_000);
    }
  });
});
