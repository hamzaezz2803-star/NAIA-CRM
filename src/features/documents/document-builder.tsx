"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, RotateCcw } from "lucide-react";

import type { CrmLeadSummary, CrmTask } from "@/features/crm/contracts";
import { buildProjects, formatDay } from "@/features/projects/project-data";

import {
  buildDocumentSections,
  buildDocx,
  buildFileName,
  countMissing,
  documentTypes,
  type DocumentSection,
  type DocumentType,
} from "./client-document";

const fieldClass =
  "w-full rounded-lg border border-[var(--maison-border)] bg-[var(--maison-page)] px-3 py-2 text-sm text-[var(--maison-text-primary)]";

const clientName = (lead: CrmLeadSummary) => lead.companyName || lead.topic;

export function DocumentBuilder({
  initialLeadId,
  initialType = "proposal",
  leads,
  tasks,
  today,
}: {
  initialLeadId?: string;
  initialType?: DocumentType;
  leads: CrmLeadSummary[];
  tasks: CrmTask[];
  today: string;
}) {
  const [leadId, setLeadId] = useState(initialLeadId);
  const [type, setType] = useState<DocumentType>(initialType);
  // Edits are kept per document while the page stays open.
  const [drafts, setDrafts] = useState<Record<string, DocumentSection[]>>({});
  const projects = useMemo(
    () => buildProjects(leads, tasks, today),
    [leads, tasks, today],
  );
  const lead = leads.find((item) => item.id === leadId) ?? leads[0];

  if (!lead) {
    return (
      <section className="rounded-xl border border-dashed border-[var(--maison-border)] bg-[var(--maison-card)] px-6 py-14 text-center text-[var(--maison-text-primary)]">
        <h1 className="font-semibold">Aucun client à documenter</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--maison-text-secondary)]">
          Ajoute un lead dans le pipeline. Si tu en as déjà, vérifie que tu es
          connecté avec Google.
        </p>
        <Link
          className="mt-5 inline-flex h-9 items-center rounded-lg bg-[var(--maison-brass)] px-3 text-xs font-bold text-[var(--maison-brass-text)]"
          href="/dashboard/leads"
        >
          Ouvrir le pipeline
        </Link>
      </section>
    );
  }

  const draftKey = `${type}:${lead.id}`;
  const sections =
    drafts[draftKey] ??
    buildDocumentSections(
      type,
      lead,
      projects.find((project) => project.id === lead.id),
    );
  const missing = countMissing(sections);
  const title = documentTypes[type];
  const subtitle = `${clientName(lead)} · ${formatDay(`${today}T12:00:00Z`)}`;

  function editSection(index: number, body: string) {
    setDrafts({
      ...drafts,
      [draftKey]: sections.map((section, position) =>
        position === index ? { ...section, body } : section,
      ),
    });
  }

  function resetDraft() {
    if (!window.confirm("Effacer tes modifications de ce document ?")) return;
    setDrafts(
      Object.fromEntries(
        Object.entries(drafts).filter(([key]) => key !== draftKey),
      ),
    );
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([buildDocx({ sections, subtitle, title })], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = buildFileName(type, clientName(lead));
    link.click();
    // Leave the browser time to start the download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6 text-[var(--maison-text-primary)]">
      <header className="border-b border-[var(--maison-border)] pb-4">
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold">
          Documents clients
        </h1>
        <p className="mt-1 text-sm text-[var(--maison-text-secondary)]">
          Le document part des données du CRM. Tu le complètes, puis tu le
          télécharges en Word. Rien n&apos;est envoyé au client.
        </p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-4 rounded-xl border border-[var(--maison-border)] bg-[var(--maison-card)] p-5 lg:sticky lg:top-20">
          <label className="block text-xs font-semibold">
            Client
            <select
              className={`${fieldClass} mt-1.5`}
              onChange={(event) => setLeadId(event.target.value)}
              value={lead.id}
            >
              {leads.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.companyName
                    ? `${item.companyName} : ${item.topic}`
                    : item.topic}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold">
            Document
            <select
              className={`${fieldClass} mt-1.5`}
              onChange={(event) => setType(event.target.value as DocumentType)}
              value={type}
            >
              {Object.entries(documentTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p
            className="text-xs leading-5 text-[var(--maison-text-secondary)]"
            role="status"
          >
            {missing
              ? `${missing} ${missing > 1 ? "passages à compléter" : "passage à compléter"} avant l'envoi.`
              : "Tous les passages sont complétés. Relis avant l'envoi."}
          </p>
          <button
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--maison-brass)] px-3 text-sm font-bold text-[var(--maison-brass-text)] transition hover:bg-[var(--maison-brass-hover)]"
            onClick={download}
            type="button"
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            Télécharger en Word
          </button>
          {drafts[draftKey] ? (
            <button
              className="inline-flex w-full items-center justify-center gap-2 text-xs font-semibold text-[var(--maison-text-secondary)] hover:text-[var(--maison-text-primary)]"
              onClick={resetDraft}
              type="button"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              Repartir du CRM
            </button>
          ) : null}
        </div>

        <article
          aria-label={title}
          className="rounded-xl border border-[var(--maison-border)] bg-[var(--maison-card)] p-6 md:p-10"
        >
          <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">
            {title}
          </h2>
          <p className="mt-1 text-sm text-[var(--maison-text-secondary)]">
            {subtitle}
          </p>
          {sections.map((section, index) => (
            <label className="mt-6 block" key={section.title}>
              <span className="text-sm font-bold">{section.title}</span>
              <textarea
                className={`${fieldClass} mt-2 resize-y leading-6`}
                onChange={(event) => editSection(index, event.target.value)}
                rows={Math.max(2, section.body.split("\n").length + 1)}
                value={section.body}
              />
            </label>
          ))}
        </article>
      </div>
    </div>
  );
}
