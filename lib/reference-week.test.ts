import { describe, expect, it } from "vitest";
import {
  REFERENCE_MONDAY_ISO,
  referenceDateForWeekday,
  weekdayWindowsToUtc,
} from "./reference-week";

describe("referenceDateForWeekday", () => {
  it("maps Monday to the reference Monday", () => {
    expect(referenceDateForWeekday(1)).toBe(REFERENCE_MONDAY_ISO);
  });

  it("maps Wednesday to two days after reference Monday", () => {
    expect(referenceDateForWeekday(3)).toBe("2024-01-03");
  });

  it("rejects invalid weekdays", () => {
    expect(() => referenceDateForWeekday(0)).toThrow();
    expect(() => referenceDateForWeekday(8)).toThrow();
  });
});

describe("weekdayWindowsToUtc", () => {
  it("builds one UTC window per selected weekday", () => {
    const windows = weekdayWindowsToUtc("UTC", [1, 3, 5], { hour: 9, minute: 0 }, { hour: 17, minute: 0 });
    expect(windows).toHaveLength(3);
    expect(windows[0].start).toBe("2024-01-01T09:00:00.000Z");
    expect(windows[0].end).toBe("2024-01-01T17:00:00.000Z");
    expect(windows[1].start).toBe("2024-01-03T09:00:00.000Z");
    expect(windows[2].start).toBe("2024-01-05T09:00:00.000Z");
  });

  it("deduplicates weekdays", () => {
    const windows = weekdayWindowsToUtc("UTC", [2, 2, 4], { hour: 10, minute: 0 }, { hour: 11, minute: 0 });
    expect(windows).toHaveLength(2);
  });

  it("converts local times in the organizer zone", () => {
    const windows = weekdayWindowsToUtc(
      "America/New_York",
      [1],
      { hour: 9, minute: 0 },
      { hour: 10, minute: 0 },
    );
    expect(windows[0].start).toBe("2024-01-01T14:00:00.000Z");
    expect(windows[0].end).toBe("2024-01-01T15:00:00.000Z");
  });

  it("rejects end before start", () => {
    expect(() =>
      weekdayWindowsToUtc("UTC", [1], { hour: 17, minute: 0 }, { hour: 9, minute: 0 }),
    ).toThrow(/after start/);
  });
});
