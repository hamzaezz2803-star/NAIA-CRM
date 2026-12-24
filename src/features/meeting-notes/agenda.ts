import type { CrmLeadSummary } from "@/features/crm/contracts";
import type { GoogleCalendarEventSummary } from "@/platform/integrations/google-workspace";

import { MEETING_TIME_ZONE, meetingDateKey } from "./calendar-day";
import type { MeetingAttendee, MeetingWorkspace } from "./contracts";

export const MEETING_AGENDA_DAYS = 7;

/** The subset of a visible CRM lead needed to place its meeting on the agenda. */
export type LeadMeeting = Pick<
  CrmLeadSummary,
  "companyName" | "contactName" | "topic"
> & { leadId: string; startsAt: string };

export type MeetingAgendaItem = {
  allDay: boolean;
  attendees: MeetingAttendee[];
  companyName?: string;
  conferenceUrl?: string;
  contactName?: string;
  dateKey: string;
  end?: string;
  /** Set when the meeting must be opened through the user's own Calendar. */
  eventId?: string;
  id: string;
  isLead: boolean;
  location?: string;
  /** Set when the CRM already created the notes workspace. */
  meetingId?: string;
  start: string;
  title: string;
};

/**
 * Keeps the leads that are booked inside the agenda window. The caller passes
 * leads it was allowed to read, so archived and confidential leads never reach
 * the agenda through a leftover meeting row.
 */
export function selectLeadMeetings(
  leads: CrmLeadSummary[],
  { timeMax, timeMin }: { timeMax: string; timeMin: string },
): LeadMeeting[] {
  const firstDay = meetingDateKey(timeMin) ?? "";
  const dayAfterLast = meetingDateKey(timeMax) ?? "";

  return leads.flatMap((lead) => {
    if (lead.status !== "meeting-booked" || !lead.leadDate) return [];
    const startsAt = normalizeLeadStart(lead.leadDate);
    const dateKey = meetingDateKey(startsAt);
    if (!dateKey || dateKey < firstDay || dateKey >= dayAfterLast) return [];
    return [
      {
        companyName: lead.companyName,
        contactName: lead.contactName,
        leadId: lead.id,
        startsAt,
        topic: lead.topic,
      },
    ];
  });
}

/** Merges Google events and CRM meetings, listing a synced meeting only once. */
export function buildMeetingAgenda({
  events,
  leadMeetings,
  now,
  workspaces,
}: {
  events: GoogleCalendarEventSummary[];
  leadMeetings: LeadMeeting[];
  now: Date;
  workspaces: MeetingWorkspace[];
}): MeetingAgendaItem[] {
  const today = meetingDateKey(now.toISOString()) ?? "";
  const linkedLeads = leadMeetings.flatMap((lead) => {
    const workspace = workspaces.find(
      (candidate) => candidate.leadId === lead.leadId,
    );
    return workspace ? [{ lead, workspace }] : [];
  });
  const mergedLeadIds = new Set<string>();

  const items = events.flatMap<MeetingAgendaItem>((event) => {
    const dateKey = meetingDateKey(event.start);
    if (!event.start || !dateKey) return [];
    const linked = linkedLeads.find(
      ({ workspace }) => workspace.calendarEventId === event.id,
    );
    if (linked) mergedLeadIds.add(linked.lead.leadId);

    return [
      {
        allDay: isDateOnly(event.start),
        attendees: (event.attendees ?? [])
          .map(({ displayName, email, responseStatus }) => ({
            displayName,
            email,
            responseStatus,
          }))
          .filter((attendee) => attendee.displayName || attendee.email),
        companyName: linked?.lead.companyName,
        conferenceUrl: event.conferenceUrl,
        contactName: linked?.lead.contactName,
        // A multi-day event that started earlier is still on today's agenda.
        dateKey: dateKey < today ? today : dateKey,
        end: event.end,
        eventId: event.id,
        id: event.id,
        isLead: Boolean(linked),
        location: event.location,
        start: event.start,
        title: event.title,
      },
    ];
  });

  for (const { lead, workspace } of linkedLeads) {
    if (mergedLeadIds.has(lead.leadId)) continue;
    const dateKey = meetingDateKey(lead.startsAt);
    if (!dateKey) continue;
    items.push({
      allDay: isDateOnly(lead.startsAt),
      attendees: workspace.attendees,
      companyName: lead.companyName,
      contactName: lead.contactName,
      dateKey,
      id: `lead:${lead.leadId}`,
      isLead: true,
      meetingId: workspace.id,
      start: lead.startsAt,
      title: lead.topic,
    });
  }

  return items.sort(
    (left, right) =>
      left.dateKey.localeCompare(right.dateKey) ||
      Number(right.allDay) - Number(left.allDay) ||
      new Date(left.start).getTime() - new Date(right.start).getTime(),
  );
}

export function groupAgendaByDay(items: MeetingAgendaItem[]) {
  const days = new Map<string, MeetingAgendaItem[]>();
  for (const item of items) {
    days.set(item.dateKey, [...(days.get(item.dateKey) ?? []), item]);
  }
  return [...days].map(([dateKey, meetings]) => ({ dateKey, meetings }));
}

/** CRM meetings have no end time: they last an hour, like their Calendar sync. */
export function isAgendaItemOver(item: MeetingAgendaItem, now: Date) {
  if (item.allDay) return false;
  const end = item.end
    ? new Date(item.end).getTime()
    : new Date(item.start).getTime() + 60 * 60 * 1_000;
  return end <= now.getTime();
}

export function formatAgendaTime(value: string | Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: MEETING_TIME_ZONE,
  }).format(new Date(value));
}

export function formatAgendaDay(dateKey: string, now: Date) {
  const today = meetingDateKey(now.toISOString()) ?? "";
  const distance = Math.round(
    (Date.parse(dateKey) - Date.parse(today)) / 86_400_000,
  );
  if (distance === 0) return "Aujourd'hui";
  if (distance === 1) return "Demain";
  const label = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    weekday: "long",
  }).format(new Date(dateKey));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function isDateOnly(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** The CRM stores a date without a time as midnight UTC. */
function normalizeLeadStart(value: string) {
  const clean = value.replace(" ", "T");
  return /T00:00:00(?:\.0+)?(?:Z|\+00(?::?00)?)?$/.test(clean)
    ? clean.slice(0, 10)
    : clean;
}
