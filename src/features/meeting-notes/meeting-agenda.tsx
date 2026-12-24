import { CalendarPlus, NotebookPen, Video } from "lucide-react";
import { Fragment } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

import {
  formatAgendaDay,
  formatAgendaTime,
  groupAgendaByDay,
  isAgendaItemOver,
  type MeetingAgendaItem,
} from "./agenda";
import { meetingDateKey } from "./calendar-day";

const PRIMARY_ACTION =
  "h-11 border-transparent bg-[var(--maison-brass)] normal-case tracking-normal text-[var(--maison-brass-text)] dark:bg-[var(--maison-brass)] dark:text-[var(--maison-brass-text)]";
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--maison-brass)]";

export function MeetingAgenda({
  calendarUnavailable,
  disabled,
  items,
  now,
  onSelect,
  selectedId,
}: {
  calendarUnavailable: boolean;
  disabled: boolean;
  items: MeetingAgendaItem[];
  now: Date;
  onSelect: (id: string) => void;
  selectedId: string;
}) {
  const today = meetingDateKey(now.toISOString()) ?? "";
  const days = groupAgendaByDay(items);
  if (days[0]?.dateKey !== today)
    days.unshift({ dateKey: today, meetings: [] });

  return (
    <nav aria-label="Agenda des meetings" className="space-y-7">
      {calendarUnavailable ? (
        <p className="rounded-lg border border-[var(--maison-border)] px-3 py-2.5 text-sm leading-6 text-[var(--maison-text-secondary)]">
          Google Calendar ne répond pas. Seuls les meetings des leads sont
          affichés.{" "}
          <a
            className={`font-medium text-[var(--maison-text-primary)] underline underline-offset-2 ${FOCUS_RING}`}
            href="/integrations"
          >
            Vérifier la connexion
          </a>
        </p>
      ) : null}

      {days.map(({ dateKey, meetings }) => {
        const isToday = dateKey === today;
        const firstRemaining = meetings.findIndex(
          (item) => !item.allDay && !isAgendaItemOver(item, now),
        );
        const nowIndex =
          firstRemaining === -1 ? meetings.length : firstRemaining;

        return (
          <section aria-labelledby={`agenda-${dateKey}`} key={dateKey}>
            <h2
              className="text-sm font-semibold text-[var(--maison-text-primary)]"
              id={`agenda-${dateKey}`}
            >
              {formatAgendaDay(dateKey, now)}
            </h2>
            {meetings.length ? (
              <ul className="mt-2 space-y-1">
                {meetings.map((item, index) => (
                  <Fragment key={item.id}>
                    {isToday && index === nowIndex ? (
                      <NowLine now={now} />
                    ) : null}
                    <li>
                      <AgendaRow
                        disabled={disabled}
                        isOver={isAgendaItemOver(item, now)}
                        isSelected={item.id === selectedId}
                        item={item}
                        onSelect={onSelect}
                      />
                    </li>
                  </Fragment>
                ))}
                {isToday && nowIndex === meetings.length ? (
                  <NowLine now={now} />
                ) : null}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[var(--maison-text-secondary)]">
                Aucun meeting prévu.
              </p>
            )}
          </section>
        );
      })}
    </nav>
  );
}

function AgendaRow({
  disabled,
  isOver,
  isSelected,
  item,
  onSelect,
}: {
  disabled: boolean;
  isOver: boolean;
  isSelected: boolean;
  item: MeetingAgendaItem;
  onSelect: (id: string) => void;
}) {
  const context = [item.companyName, item.contactName]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      aria-current={isSelected ? "true" : undefined}
      className={`grid w-full grid-cols-[3.25rem_minmax(0,1fr)] gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${FOCUS_RING} ${
        isSelected
          ? "bg-[var(--maison-sidebar)] text-white dark:bg-[var(--maison-border)] dark:text-[var(--maison-text-primary)]"
          : "text-[var(--maison-text-primary)] hover:bg-[var(--maison-border-subtle)] disabled:opacity-60"
      }`}
      disabled={disabled}
      onClick={() => onSelect(item.id)}
      type="button"
    >
      <span className="pt-px text-sm font-semibold tabular-nums">
        {item.allDay ? "Journée" : formatAgendaTime(item.start)}
      </span>
      <span className="min-w-0">
        <span
          className={`block text-sm font-medium leading-5 ${
            isOver && !isSelected ? "text-[var(--maison-text-secondary)]" : ""
          }`}
        >
          {item.title}
        </span>
        {context || item.isLead ? (
          <span
            className={`mt-0.5 block truncate text-xs ${
              isSelected
                ? "text-white/75 dark:text-[var(--maison-text-secondary)]"
                : "text-[var(--maison-text-secondary)]"
            }`}
          >
            {context ? `Lead : ${context}` : "Lead"}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function NowLine({ now }: { now: Date }) {
  return (
    <li className="flex items-center gap-3 px-3 py-1">
      <span className="w-[3.25rem] text-xs font-semibold tabular-nums text-[var(--maison-text-secondary)]">
        <span className="sr-only">Maintenant, </span>
        {formatAgendaTime(now)}
      </span>
      <span
        aria-hidden="true"
        className="h-0.5 flex-1 rounded-full bg-[var(--maison-brass)]"
      />
    </li>
  );
}

/** Fills the notes panel until a meeting is opened. */
export function NextMeetingPanel({
  disabled,
  items,
  now,
  onCreate,
  onSelect,
}: {
  disabled: boolean;
  items: MeetingAgendaItem[];
  now: Date;
  onCreate: () => void;
  onSelect: (id: string) => void;
}) {
  const next =
    items.find((item) => !item.allDay && !isAgendaItemOver(item, now)) ??
    items.find((item) => item.allDay);

  if (!next) {
    return (
      <div className="flex flex-1 flex-col justify-center px-6 py-14 sm:px-12">
        <h2 className="font-serif text-3xl text-[var(--maison-text-primary)]">
          Aucun meeting à venir
        </h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-[var(--maison-text-secondary)]">
          Les leads au statut « Meeting fixé » et les événements de ton Google
          Calendar apparaissent ici sept jours à l&apos;avance.
        </p>
        <Button
          className={`mt-7 self-start ${PRIMARY_ACTION}`}
          onClick={onCreate}
        >
          <CalendarPlus aria-hidden="true" className="h-4 w-4" />
          Nouveau meeting
        </Button>
      </div>
    );
  }

  const people = next.attendees
    .map((attendee) => attendee.displayName ?? attendee.name ?? attendee.email)
    .filter(Boolean);
  const hasStarted = !next.allDay && new Date(next.start) <= now;
  const day = formatAgendaDay(next.dateKey, now);

  return (
    <div className="flex flex-1 flex-col justify-center px-6 py-14 sm:px-12">
      <p className="text-sm font-medium text-[var(--maison-text-secondary)]">
        {hasStarted ? "Meeting en cours" : "Prochain meeting"}
      </p>
      <h2 className="mt-2 max-w-2xl text-balance font-serif text-3xl leading-tight text-[var(--maison-text-primary)] sm:text-4xl">
        {next.title}
      </h2>
      <dl className="mt-7 grid max-w-xl grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm text-[var(--maison-text-primary)]">
        <Detail label="Quand">
          {next.allDay
            ? `${day}, toute la journée`
            : `${day}, ${formatAgendaTime(next.start)}${
                next.end ? ` à ${formatAgendaTime(next.end)}` : ""
              }`}
        </Detail>
        {next.companyName ? (
          <Detail label="Entreprise">{next.companyName}</Detail>
        ) : null}
        {next.contactName ? (
          <Detail label="Contact">{next.contactName}</Detail>
        ) : null}
        {people.length ? (
          <Detail label="Participants">{people.join(", ")}</Detail>
        ) : null}
        {next.location ? <Detail label="Lieu">{next.location}</Detail> : null}
      </dl>
      <div className="mt-9 flex flex-wrap gap-3">
        <Button
          className={PRIMARY_ACTION}
          disabled={disabled}
          onClick={() => onSelect(next.id)}
        >
          <NotebookPen aria-hidden="true" className="h-4 w-4" />
          Prendre des notes
        </Button>
        {next.conferenceUrl ? (
          <a
            className={buttonVariants({
              className: "h-11 normal-case tracking-normal",
              variant: "outline",
            })}
            href={next.conferenceUrl}
            rel="noreferrer"
            target="_blank"
          >
            <Video aria-hidden="true" className="h-4 w-4" />
            Rejoindre
          </a>
        ) : null}
      </div>
    </div>
  );
}

function Detail({ children, label }: { children: string; label: string }) {
  return (
    <>
      <dt className="text-[var(--maison-text-secondary)]">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
