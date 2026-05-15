import { DateTime } from "luxon";
import type { MeetingOption } from "./matching";

export type WeeklyMeetingLabel = {
  primary: string;
  secondary: string;
};

export function formatWeeklyMeetingOption(
  option: MeetingOption,
  organizerZone: string,
): WeeklyMeetingLabel {
  const start = DateTime.fromISO(option.start, { zone: "utc" }).setZone(organizerZone);
  const end = DateTime.fromISO(option.end, { zone: "utc" }).setZone(organizerZone);
  if (!start.isValid || !end.isValid) {
    return { primary: "Invalid time", secondary: "" };
  }
  const day = start.toFormat("ccc");
  const range = `${start.toFormat("HH:mm")} – ${end.toFormat("HH:mm")}`;
  return {
    primary: `${day} ${range}`,
    secondary: `${organizerZone} · Any week — pick a calendar date with your group`,
  };
}
