"use client";

import { useEffect, useRef, useState } from "react";

import type { CrmLeadStatus, CrmLeadSummary } from "@/features/crm/contracts";

import type { SearchPreview } from "./quick-answers";

const columns: { color: string; name: string; status: CrmLeadStatus }[] = [
  { color: "#3b82f6", name: "À contacter", status: "lead-to-contact" },
  { color: "#a8a29e", name: "Contacté", status: "contacted" },
  { color: "#f59e0b", name: "À relancer", status: "to-follow-up" },
  { color: "#6366f1", name: "Meeting fixé", status: "meeting-booked" },
  { color: "#8b5cf6", name: "Proposition", status: "proposal-sent" },
  { color: "#22c55e", name: "Gagné", status: "won" },
  { color: "#78716c", name: "Dead end", status: "dead-end" },
];

const menu = [
  { name: "Dashboard", route: "/dashboard" },
  { name: "Pipeline", route: "/dashboard/leads" },
  { name: "Relances", route: "/dashboard/follow-ups" },
  { name: "Clients", route: "/dashboard/clients" },
  { name: "Meetings", route: "/meetings" },
  { name: "Drive", route: "/dashboard/drives" },
];

const VISIBLE_COLUMNS = 3;
const VISIBLE_CARDS = 4;
const VISIBLE_ROWS = 6;
// When the cursor reaches the menu, clicks, reads the page, then the result.
const STEP_TIMES_MS = [250, 850, 1300, 2000];
const STEP = { menu: 1, opened: 2, reading: 3, found: 4 } as const;

/** Matching leads first, so that they are never cut off. */
function matchesFirst(leads: CrmLeadSummary[], matchIds: Set<string>) {
  return [...leads].sort(
    (a, b) => Number(matchIds.has(b.id)) - Number(matchIds.has(a.id)),
  );
}

/**
 * Miniature of the CRM drawn with the user's leads. It shows which page and
 * which leads an answer comes from; it does not drive the real interface.
 */
export function NaiaSearchPreview({
  leads,
  onOpen,
  preview,
}: {
  leads: CrmLeadSummary[];
  onOpen: () => void;
  preview: SearchPreview;
}) {
  const screenRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [cursor, setCursor] = useState({ x: 230, y: 170 });

  useEffect(() => {
    const isReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timers = STEP_TIMES_MS.map((delay, index) =>
      setTimeout(() => setStep(index + 1), isReduced ? 0 : delay),
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  // The cursor goes to the element of the current step, wherever it is.
  useEffect(() => {
    const screen = screenRef.current;
    const name =
      step >= STEP.found ? "match" : step >= STEP.reading ? "area" : "menu";
    const target =
      step === 0
        ? null
        : (screen?.querySelector(`[data-target="${name}"]`) ??
          screen?.querySelector('[data-target="area"]'));
    if (!screen || !target) return;
    const from = screen.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    setCursor({
      x: to.left - from.left + Math.min(to.width * 0.6, 60),
      y: to.top - from.top + Math.min(to.height * 0.6, 16),
    });
  }, [step]);

  const isOpened = step >= STEP.opened;
  const isFound = step >= STEP.found;
  const matchIds = new Set(preview.matchIds);
  const isPipeline = preview.route === "/dashboard/leads";
  const isLeadPage =
    isPipeline || ["/meetings", "/dashboard/clients"].includes(preview.route);
  const pageName =
    menu.find((item) => item.route === preview.route)?.name ??
    preview.label.replace(/^(les|le|la|l')\s*/, "");
  const items = menu.some((item) => item.route === preview.route)
    ? menu
    : [...menu.slice(0, -1), { name: pageName, route: preview.route }];

  const columnIndex = columns.findIndex(
    (column) => column.status === preview.status,
  );
  const firstColumn = Math.min(
    Math.max(columnIndex - 1, 0),
    columns.length - VISIBLE_COLUMNS,
  );
  const activeColumn = columns[columnIndex];
  const rows = matchIds.size
    ? leads.filter((lead) => matchIds.has(lead.id))
    : leads;
  const firstMatchId = matchesFirst(leads, matchIds).find((lead) =>
    matchIds.has(lead.id),
  )?.id;

  const caption = !isOpened
    ? `J'ouvre ${preview.label}`
    : !isFound
      ? activeColumn
        ? `Je regarde « ${activeColumn.name} »`
        : `Je lis ${preview.label}`
      : matchIds.size
        ? `${matchIds.size} ${matchIds.size > 1 ? "résultats trouvés" : "résultat trouvé"}`
        : isLeadPage && leads.length === 0
          ? "Aucune donnée visible"
          : `Source : ${preview.label}`;

  const leadProps = (lead: CrmLeadSummary) => ({
    className: isFound && matchIds.has(lead.id) ? "is-match" : undefined,
    "data-target": lead.id === firstMatchId ? "match" : undefined,
  });

  return (
    <button
      aria-label={`Ouvrir ${preview.label}`}
      className="np-window"
      onClick={onOpen}
      type="button"
    >
      <style>{styles}</style>
      <span className="np-bar">
        <i />
        <i />
        <i />
        <span>NAIA-os / {isOpened ? pageName : "Dashboard"}</span>
      </span>
      <div aria-hidden="true" className="np-screen" ref={screenRef}>
        <div className="np-menu">
          {items.map((item) => {
            const isTarget = item.route === preview.route;
            const isActive = isOpened ? isTarget : item.route === "/dashboard";
            return (
              <span
                className={isActive ? "is-active" : undefined}
                data-target={isTarget ? "menu" : undefined}
                key={item.route}
              >
                {item.name}
              </span>
            );
          })}
        </div>
        <div className="np-page" key={isOpened ? "page" : "home"}>
          <b>{isOpened ? pageName : "Dashboard"}</b>
          {!isOpened || !isLeadPage ? (
            <div className="np-blocks" data-target="area">
              <i />
              <i />
              <i />
              <i />
            </div>
          ) : isPipeline ? (
            <div className="np-board">
              {columns
                .slice(firstColumn, firstColumn + VISIBLE_COLUMNS)
                .map((column) => {
                  const columnLeads = matchesFirst(
                    leads.filter((lead) => lead.status === column.status),
                    matchIds,
                  );
                  const isRead = activeColumn
                    ? column === activeColumn
                    : column === columns[0];
                  return (
                    <div
                      className={
                        step >= STEP.reading && column === activeColumn
                          ? "is-read"
                          : undefined
                      }
                      data-target={isRead ? "area" : undefined}
                      key={column.status}
                    >
                      <small>
                        <i style={{ background: column.color }} />
                        {column.name}
                        <em>{columnLeads.length}</em>
                      </small>
                      {columnLeads.slice(0, VISIBLE_CARDS).map((lead) => (
                        <span key={lead.id} {...leadProps(lead)}>
                          {lead.companyName || lead.topic}
                        </span>
                      ))}
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="np-rows" data-target="area">
              {rows.slice(0, VISIBLE_ROWS).map((lead) => (
                <span key={lead.id} {...leadProps(lead)}>
                  <strong>{lead.companyName || lead.topic}</strong>
                  {lead.contactName}
                </span>
              ))}
            </div>
          )}
        </div>
        <svg
          className="np-cursor"
          height="20"
          style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
          viewBox="0 0 20 20"
          width="20"
        >
          {step === STEP.opened || step === STEP.found ? (
            <circle className="np-click" cx="3" cy="3" key={step} r="3" />
          ) : null}
          <path
            d="M2 1.5 16 9l-6.2 1.6L7 16.5z"
            fill="#14293c"
            stroke="#fff"
            strokeLinejoin="round"
            strokeWidth="1.4"
          />
        </svg>
      </div>
      <span className="np-caption">
        {caption}
        <span>Ouvrir ↗</span>
      </span>
    </button>
  );
}

const styles = `
.np-window{display:block;width:100%;margin-top:14px;padding:0;overflow:hidden;border:1px solid rgba(20,41,60,.28);border-radius:8px;
  background:#f6f3ec;text-align:left;box-shadow:0 10px 26px rgba(20,41,60,.16);animation:nrIn .35s ease both}
.np-window:hover{border-color:#b08d4f}
.np-bar{display:flex;align-items:center;gap:4px;height:20px;padding:0 8px;background:#0e1f2f;color:#b6c6d4;font:500 9px/1 var(--mono)}
.np-bar i{width:6px;height:6px;border-radius:50%;background:#d4b978}
.np-bar i:nth-child(2){background:#5b9bd5}.np-bar i:nth-child(3){background:#5c6b7a}
.np-bar span{margin-left:8px}
.np-screen{position:relative;display:flex;height:186px;overflow:hidden}
.np-menu{flex:0 0 74px;display:flex;flex-direction:column;gap:3px;padding:8px 6px;background:#14293c;color:#b6c6d4;font-size:9px;line-height:1.2}
.np-menu span{padding:5px 6px;border-radius:4px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;transition:background .2s}
.np-menu .is-active{background:rgba(201,168,76,.24);color:#f0d890}
.np-page{flex:1;min-width:0;padding:8px 9px;animation:npPage .3s ease both}
.np-page>b{display:block;margin-bottom:7px;font:500 14px/1 var(--font-playfair),Georgia,serif}
.np-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.np-board>div{min-height:140px;padding:5px;border:1px solid rgba(20,41,60,.1);border-radius:5px;transition:border-color .25s,background .25s}
.np-board>.is-read{border-color:#b08d4f;background:rgba(212,185,120,.16)}
.nr-shell .np-board small{display:flex;align-items:center;gap:3px;margin-bottom:5px;font:600 7px/1.2 var(--font-geist-sans),Arial,sans-serif;letter-spacing:0;white-space:nowrap}
.np-board small i{flex:0 0 5px;height:5px;border-radius:50%}
.np-board small em{margin-left:auto;font-style:normal}
.np-board span,.np-rows span{display:block;margin-bottom:4px;padding:5px;overflow:hidden;border:1px solid rgba(20,41,60,.12);border-radius:4px;
  background:#fff;font-size:8.5px;line-height:1.2;white-space:nowrap;text-overflow:ellipsis;transition:background .25s,box-shadow .25s}
.np-rows span{display:flex;gap:8px;justify-content:space-between}
.np-rows strong{font-weight:600}
.np-window .is-match{background:#fdf3d3;border-color:#b08d4f;box-shadow:0 0 0 1px #b08d4f}
.np-blocks{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.np-blocks i{height:62px;border:1px solid rgba(20,41,60,.1);border-radius:5px;background:linear-gradient(#e6e0d2 0 0) 8px 10px/45% 5px no-repeat,linear-gradient(#ece7da 0 0) 8px 22px/70% 5px no-repeat,#fff}
.np-cursor{position:absolute;top:0;left:0;overflow:visible;transition:transform .5s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(20,41,60,.4))}
.np-click{fill:none;stroke:#b08d4f;stroke-width:1.5;transform-origin:3px 3px;animation:npClick .5s ease-out both}
.np-caption{display:flex;justify-content:space-between;gap:10px;padding:8px 10px;border-top:1px solid rgba(20,41,60,.12);background:#fff;font-size:11.5px;font-weight:500}
.np-caption span{color:#8a6a2f;font-weight:400}
@keyframes npPage{from{opacity:0;transform:translateY(5px)}}
@keyframes npClick{from{transform:scale(1);opacity:1}to{transform:scale(5);opacity:0}}
`;
