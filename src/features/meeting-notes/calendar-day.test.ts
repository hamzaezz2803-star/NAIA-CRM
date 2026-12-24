import { describe, expect, it } from "vitest";

import { getMeetingDayBounds, meetingDateKey } from "./calendar-day";

describe("meeting calendar day", () => {
  it("returns the full Casablanca day, including meetings that already started", () => {
    expect(getMeetingDayBounds(new Date("2026-08-10T08:30:00.000Z"))).toEqual({
      dateKey: "2026-08-10",
      timeMax: "2026-08-10T23:00:00.000Z",
      timeMin: "2026-08-09T23:00:00.000Z",
    });
  });

  it("can cover several days", () => {
    expect(
      getMeetingDayBounds(new Date("2026-08-10T08:30:00.000Z"), 7),
    ).toMatchObject({
      timeMax: "2026-08-16T23:00:00.000Z",
      timeMin: "2026-08-09T23:00:00.000Z",
    });
  });

  it("maps timed and all-day events to their Casablanca day", () => {
    expect(meetingDateKey("2026-08-10")).toBe("2026-08-10");
    expect(meetingDateKey("2026-08-09T23:15:00.000Z")).toBe("2026-08-10");
    expect(meetingDateKey("2026-08-10T23:15:00.000Z")).toBe("2026-08-11");
    expect(meetingDateKey("invalid")).toBeUndefined();
  });
});
