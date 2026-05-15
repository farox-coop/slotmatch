import { describe, expect, it } from "vitest";
import { formatWeeklyMeetingOption } from "./format-weekly";

describe("formatWeeklyMeetingOption", () => {
  it("formats weekday and time range without calendar date", () => {
    const label = formatWeeklyMeetingOption(
      { start: "2024-01-03T14:00:00.000Z", end: "2024-01-03T15:00:00.000Z" },
      "UTC",
    );
    expect(label.primary).toMatch(/^Wed \d{2}:\d{2} – \d{2}:\d{2}$/);
    expect(label.secondary).toContain("Any week");
    expect(label.primary).not.toMatch(/Jan|2024/);
  });
});
