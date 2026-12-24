import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchLeadsAction: vi.fn(),
  fetchMeetingIntelligenceAction: vi.fn(),
  getAppSession: vi.fn(),
  listGoogleCalendarEvents: vi.fn(),
}));

vi.mock("@/features/crm/actions", () => ({
  fetchLeadsAction: mocks.fetchLeadsAction,
}));

vi.mock("@/features/meeting-notes/actions", () => ({
  fetchMeetingIntelligenceAction: mocks.fetchMeetingIntelligenceAction,
}));

vi.mock("@/platform/auth/session", () => ({
  getAppSession: mocks.getAppSession,
}));

vi.mock("@/platform/integrations/google-workspace", () => ({
  listGoogleCalendarEvents: mocks.listGoogleCalendarEvents,
}));

vi.mock("@/features/meeting-notes/meeting-intelligence-workspace", () => ({
  MeetingIntelligenceWorkspace: ({
    calendarEvents,
    calendarUnavailable,
    leadMeetings,
    variant,
  }: {
    calendarEvents: Array<{ id: string; title: string }>;
    calendarUnavailable: boolean;
    leadMeetings: Array<{ leadId: string; topic: string }>;
    variant: string;
  }) => (
    <div
      data-calendar-unavailable={String(calendarUnavailable)}
      data-testid="meeting-workspace"
      data-variant={variant}
    >
      {calendarEvents.map((event) => (
        <span key={event.id}>{event.title}</span>
      ))}
      {leadMeetings.map((lead) => (
        <span key={lead.leadId}>{lead.topic}</span>
      ))}
    </div>
  ),
}));

import MeetingsPage from "./page";

describe("Meetings page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-10T08:30:00.000Z"));
    mocks.getAppSession.mockResolvedValue({
      authMode: "supabase",
      isSupabaseConfigured: true,
      organization: { name: "Qarizmi", slug: "qarizmi" },
      user: { email: "ali@qarizmi.com", name: "Ali", role: "owner" },
    });
    mocks.fetchMeetingIntelligenceAction.mockResolvedValue({
      configured: true,
      meetings: [],
      organizationId: "org-1",
    });
    mocks.fetchLeadsAction.mockResolvedValue([]);
    mocks.listGoogleCalendarEvents.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("keeps manual note taking available when Google Calendar is unavailable", async () => {
    mocks.listGoogleCalendarEvents.mockRejectedValue(
      new Error("Google Workspace is not connected for this user."),
    );

    render(await MeetingsPage());

    expect(screen.getByTestId("meeting-workspace")).toHaveAttribute(
      "data-variant",
      "focus",
    );
    expect(screen.getByTestId("meeting-workspace")).toHaveAttribute(
      "data-calendar-unavailable",
      "true",
    );
  });

  it("loads seven complete Casablanca days of Calendar events", async () => {
    mocks.listGoogleCalendarEvents.mockResolvedValue([
      {
        id: "evt-oracle",
        start: "2026-08-10T10:30:00+01:00",
        title: "Oracle: AI & Data management Q/A",
      },
    ]);

    render(await MeetingsPage());

    expect(mocks.listGoogleCalendarEvents).toHaveBeenCalledWith({
      maxResults: 50,
      timeMax: "2026-08-16T23:00:00.000Z",
      timeMin: "2026-08-09T23:00:00.000Z",
    });
    expect(
      screen.getByText("Oracle: AI & Data management Q/A"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("meeting-workspace")).toHaveAttribute(
      "data-calendar-unavailable",
      "false",
    );
  });

  it("shows booked leads even when Google Calendar is unavailable", async () => {
    mocks.listGoogleCalendarEvents.mockRejectedValue(new Error("offline"));
    mocks.fetchLeadsAction.mockResolvedValue([
      {
        id: "lead-1",
        leadDate: "2026-08-11T10:00:00.000Z",
        status: "meeting-booked",
        topic: "Démo Atlas",
      },
      {
        id: "lead-2",
        leadDate: "2026-08-11T10:00:00.000Z",
        status: "lead-to-contact",
        topic: "Lead à contacter",
      },
    ]);

    render(await MeetingsPage());

    expect(screen.getByText("Démo Atlas")).toBeInTheDocument();
    expect(screen.queryByText("Lead à contacter")).not.toBeInTheDocument();
  });

  it("does not load meeting data for a session without an email", async () => {
    mocks.getAppSession.mockResolvedValue({
      authMode: "supabase",
      isSupabaseConfigured: true,
      organization: { name: "Qarizmi", slug: "qarizmi" },
      user: {
        email: "",
        name: "Stagiaire",
        role: "member",
      },
    });

    render(await MeetingsPage());

    expect(
      screen.getByText("Connecte-toi pour accéder aux notes de meeting."),
    ).toBeInTheDocument();
    expect(mocks.listGoogleCalendarEvents).not.toHaveBeenCalled();
    expect(mocks.fetchLeadsAction).not.toHaveBeenCalled();
    expect(mocks.fetchMeetingIntelligenceAction).not.toHaveBeenCalled();
  });
});
