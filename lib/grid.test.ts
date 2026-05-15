import { describe, expect, it } from "vitest";
import { weekdayWindowsToUtc } from "./reference-week";
import {
  blockHalfHourSteps,
  buildAvailabilityMatrix,
  buildGridCells,
  buildWeeklyAvailabilityMatrix,
  cellStartsInAnchoredBlock,
  groupCellsByDay,
  timeLabelInZone,
} from "./grid";

describe("buildGridCells", () => {
  it("returns discrete 30m cells fully inside organizer windows", () => {
    const cells = buildGridCells([
      {
        startTime: new Date(Date.UTC(2024, 5, 1, 10, 0, 0)),
        endTime: new Date(Date.UTC(2024, 5, 1, 12, 0, 0)),
      },
    ]);
    expect(cells).toHaveLength(4);
    expect(cells[0].startUtc).toBe("2024-06-01T10:00:00.000Z");
    expect(cells[3].endUtc).toBe("2024-06-01T12:00:00.000Z");
  });

  it("uses the configured slot duration", () => {
    const cells = buildGridCells(
      [
        {
          startTime: new Date(Date.UTC(2024, 5, 1, 9, 0, 0)),
          endTime: new Date(Date.UTC(2024, 5, 1, 12, 0, 0)),
        },
      ],
      60,
    );
    expect(cells).toEqual([
      {
        startUtc: "2024-06-01T09:00:00.000Z",
        endUtc: "2024-06-01T10:00:00.000Z",
      },
      {
        startUtc: "2024-06-01T10:00:00.000Z",
        endUtc: "2024-06-01T11:00:00.000Z",
      },
      {
        startUtc: "2024-06-01T11:00:00.000Z",
        endUtc: "2024-06-01T12:00:00.000Z",
      },
    ]);
  });

  it("returns empty for empty input", () => {
    expect(buildGridCells([])).toEqual([]);
  });
});

describe("groupCellsByDay", () => {
  it("groups by local calendar day in the given zone", () => {
    const cells = buildGridCells([
      {
        startTime: new Date(Date.UTC(2024, 5, 1, 8, 0, 0)),
        endTime: new Date(Date.UTC(2024, 5, 3, 8, 0, 0)),
      },
    ]);
    const cols = groupCellsByDay(cells, "America/New_York");
    expect(cols.length).toBeGreaterThanOrEqual(2);
    expect(cols.every((c) => c.cells.length > 0)).toBe(true);
  });
});

describe("buildAvailabilityMatrix", () => {
  it("builds rows aligned to local minutes for the zone", () => {
    const cells = buildGridCells([
      {
        startTime: new Date(Date.UTC(2024, 5, 3, 14, 0, 0)),
        endTime: new Date(Date.UTC(2024, 5, 3, 15, 30, 0)),
      },
    ]);
    const matrix = buildAvailabilityMatrix(cells, "UTC");
    expect(matrix.dayColumns.length).toBeGreaterThan(0);
    expect(matrix.rows.length).toBeGreaterThan(0);
    const withSlot = matrix.rows.find((r) =>
      [...r.slotStartsByDay.values()].some((v) => v !== null),
    );
    expect(withSlot).toBeDefined();
  });

  it("builds one row per configured slot duration", () => {
    const cells = buildGridCells(
      [
        {
          startTime: new Date(Date.UTC(2024, 5, 3, 9, 0, 0)),
          endTime: new Date(Date.UTC(2024, 5, 3, 12, 0, 0)),
        },
      ],
      60,
    );
    const matrix = buildAvailabilityMatrix(cells, "UTC");
    expect(matrix.rows.map((r) => r.minuteOfDay)).toEqual([9 * 60, 10 * 60, 11 * 60]);
  });
});

describe("timeLabelInZone", () => {
  it("formats UTC instant in the target zone", () => {
    expect(timeLabelInZone("2024-06-01T17:00:00.000Z", "America/New_York")).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("blockHalfHourSteps", () => {
  it("maps meeting length to number of 30m cells", () => {
    expect(blockHalfHourSteps(30)).toBe(1);
    expect(blockHalfHourSteps(60)).toBe(2);
    expect(blockHalfHourSteps(90)).toBe(3);
    expect(blockHalfHourSteps(180)).toBe(6);
  });
});

describe("buildWeeklyAvailabilityMatrix", () => {
  it("uses weekday columns in organizer zone", () => {
    const windows = weekdayWindowsToUtc("UTC", [1, 3], { hour: 9, minute: 0 }, { hour: 11, minute: 0 });
    const cells = buildGridCells(
      windows.map((w) => ({
        startTime: new Date(w.start),
        endTime: new Date(w.end),
      })),
    );
    const matrix = buildWeeklyAvailabilityMatrix(cells, "UTC", "UTC");
    expect(matrix.monthHeading).toBe("");
    expect(matrix.dayColumns.map((c) => c.dayLabel)).toEqual(["MON", "WED"]);
    expect(matrix.rows.length).toBeGreaterThan(0);
  });

  it("maps cells when display zone differs from organizer", () => {
    const windows = weekdayWindowsToUtc(
      "America/New_York",
      [1],
      { hour: 9, minute: 0 },
      { hour: 10, minute: 30 },
    );
    const cells = buildGridCells(
      windows.map((w) => ({
        startTime: new Date(w.start),
        endTime: new Date(w.end),
      })),
    );
    const matrix = buildWeeklyAvailabilityMatrix(cells, "America/New_York", "UTC");
    expect(matrix.dayColumns).toHaveLength(1);
    const monCol = matrix.dayColumns[0]!.dayKey;
    const withSlot = matrix.rows.filter((r) => r.slotStartsByDay.get(monCol) !== null);
    expect(withSlot.length).toBeGreaterThan(0);
  });
});

describe("cellStartsInAnchoredBlock", () => {
  const cells = buildGridCells([
    {
      startTime: new Date(Date.UTC(2024, 5, 1, 9, 0, 0)),
      endTime: new Date(Date.UTC(2024, 5, 1, 11, 0, 0)),
    },
  ]);

  it("returns full block for 60 minutes from 9:00", () => {
    const anchor = "2024-06-01T09:00:00.000Z";
    const { full, partial } = cellStartsInAnchoredBlock(anchor, cells, 2);
    expect(full).toEqual(["2024-06-01T09:00:00.000Z", "2024-06-01T09:30:00.000Z"]);
    expect(partial).toEqual(full);
  });

  it("returns full block for 90 minutes through 10:30", () => {
    const anchor = "2024-06-01T09:00:00.000Z";
    const { full } = cellStartsInAnchoredBlock(anchor, cells, 3);
    expect(full).toEqual([
      "2024-06-01T09:00:00.000Z",
      "2024-06-01T09:30:00.000Z",
      "2024-06-01T10:00:00.000Z",
    ]);
  });

  it("returns null full when the block extends past the grid", () => {
    const anchor = "2024-06-01T10:30:00.000Z";
    const { full, partial } = cellStartsInAnchoredBlock(anchor, cells, 2);
    expect(full).toBeNull();
    expect(partial).toEqual(["2024-06-01T10:30:00.000Z"]);
  });
});
