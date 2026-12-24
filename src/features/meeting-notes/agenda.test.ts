import { describe, expect, it } from "vitest";

import type { CrmLeadSummary } from "@/features/crm/contracts";

import {
  buildMeetingAgenda,
  formatAgendaDay,
  isAgendaItemOver,
  selectLeadMeetings,
} from "./agenda";
import type { MeetingWorkspace } from "./contracts";

const now = new Date("2026-08-10T08:30:00.000Z");
const bounds = {
  timeMax: "2026-08-16T23:00:00.000Z",
  timeMin: "2026-08-09T23:00:00.000Z",
};

function lead(overrides: Partial<CrmLeadSummary>) {
  return {
    companyName: "Atlas",
    id: "lead-1",
    leadDate: "2026-08-10T10:00:00+00:00",
    status: "meeting-booked",
    topic: "Démo Atlas",
    ...overrides,
  } as CrmLeadSummary;
}

function workspace(overrides: Partial<MeetingWorkspace> = {}) {
  return {
    attendees: [],
    id: "meeting-1",
    leadId: "lead-1",
    liveNotesMarkdown: "",
    organizationId: "org-1",
    status: "scheduled",
    title: "Démo Atlas",
    ...overrides,
  } satisfies MeetingWorkspace;
}

describe("selectLeadMeetings", () => {
  it("keeps only booked leads inside the agenda window", () => {
    const selected = selectLeadMeetings(
      [
        lead({ id: "today" }),
        lead({ id: "last-day", leadDate: "2026-08-16T10:00:00+00:00" }),
        lead({ id: "too-late", leadDate: "2026-08-17T10:00:00+00:00" }),
        lead({ id: "yesterday", leadDate: "2026-08-09T10:00:00+00:00" }),
        lead({ id: "undated", leadDate: undefined }),
        lead({ id: "not-booked", status: "lead-to-contact" }),
      ],
      bounds,
    );

    expect(selected.map((item) => item.leadId)).toEqual(["today", "last-day"]);
  });

  it("treats a lead date without a time as an all-day meeting", () => {
    expect(
      selectLeadMeetings(
        [lead({ leadDate: "2026-08-10T00:00:00+00:00" })],
        bounds,
      )[0]?.startsAt,
    ).toBe("2026-08-10");
  });
});

describe("buildMeetingAgenda", () => {
  it("shows a CRM meeting that is not in Google Calendar", () => {
    const agenda = buildMeetingAgenda({
      events: [],
      leadMeetings: selectLeadMeetings([lead({})], bounds),
      now,
      workspaces: [workspace()],
    });

    expect(agenda).toEqual([
      expect.objectContaining({
        companyName: "Atlas",
        isLead: true,
        meetingId: "meeting-1",
        title: "Démo Atlas",
      }),
    ]);
  });

  it("lists a lead synced with Google Calendar only once", () => {
    const agenda = buildMeetingAgenda({
      events: [
        { id: "evt-1", start: "2026-08-10T10:00:00Z", title: "Démo Atlas" },
        { id: "evt-2", start: "2026-08-10T09:00:00Z", title: "Point interne" },
      ],
      leadMeetings: selectLeadMeetings([lead({})], bounds),
      now,
      workspaces: [workspace({ calendarEventId: "evt-1" })],
    });

    expect(agenda.map((item) => [item.id, item.isLead])).toEqual([
      ["evt-2", false],
      ["evt-1", true],
    ]);
  });
});

it("labels days and detects finished meetings", () => {
  const [item] = buildMeetingAgenda({
    events: [],
    leadMeetings: selectLeadMeetings([lead({})], bounds),
    now,
    workspaces: [workspace()],
  });

  expect(formatAgendaDay("2026-08-10", now)).toBe("Aujourd'hui");
  expect(formatAgendaDay("2026-08-11", now)).toBe("Demain");
  expect(formatAgendaDay("2026-08-12", now)).toBe("Mercredi 12 août");
  expect(isAgendaItemOver(item, now)).toBe(false);
  expect(isAgendaItemOver(item, new Date("2026-08-10T11:00:00Z"))).toBe(true);
});
