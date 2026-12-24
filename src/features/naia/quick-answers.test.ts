import { describe, expect, it } from "vitest";

import type { CrmLeadSummary } from "@/features/crm/contracts";

import {
  answerListQuestion,
  resolveNavigation,
  resolveSearchPreview,
} from "./quick-answers";

const now = new Date("2026-12-23T10:00:00Z");
const lead = (values: Partial<CrmLeadSummary>): CrmLeadSummary => ({
  accessScope: "organization",
  createdAt: "2026-12-01T00:00:00Z",
  id: values.companyName ?? "lead",
  organizationId: "org",
  status: "lead-to-contact",
  topic: "Projet",
  updatedAt: "2026-12-01T00:00:00Z",
  ...values,
});
const leads = [
  lead({
    companyName: "Atlas",
    contactName: "Karim",
    leadDate: "2026-12-24T09:00:00Z",
    status: "meeting-booked",
  }),
  lead({
    companyName: "Medina",
    leadDate: "2027-01-20T09:00:00Z",
    status: "meeting-booked",
  }),
  lead({
    companyName: "Sahara",
    leadDate: "2026-12-20T09:00:00Z",
    status: "to-follow-up",
  }),
  lead({ companyName: "Cèdre", status: "dead-end" }),
];

describe("resolveNavigation", () => {
  it.each([
    ["redirect moi vers les pipline", "/dashboard/leads"],
    ["Redirige-moi vers la page des clients", "/dashboard/clients"],
    ["rederiger vers les meetngs", "/meetings"],
    ["ouvre les relances", "/dashboard/follow-ups"],
    ["va sur le dashboard", "/dashboard"],
    ["montre-moi la page projets", "/projects"],
  ])("opens the page for: %s", (command, route) => {
    expect(resolveNavigation(command)?.route).toBe(route);
  });

  it.each([
    "ouvre une opportunité pour Atlas",
    "liste des meetings",
    "Quels sont les leads à relancer dans le CRM ?",
    "J'ai parlé à Karim du pipeline",
  ])("does not navigate for: %s", (command) => {
    expect(resolveNavigation(command)).toBeNull();
  });
});

describe("resolveSearchPreview", () => {
  const preview = (command: string) =>
    resolveSearchPreview(command, leads, now);

  it("shows the page and the leads the answer comes from", () => {
    expect(preview("liste des meetings")).toMatchObject({
      matchIds: ["Atlas", "Medina"],
      route: "/meetings",
    });
    expect(
      preview("Quelle est l'opportunité qui a été perdue ?"),
    ).toMatchObject({
      matchIds: ["Cèdre"],
      route: "/dashboard/leads",
      status: "dead-end",
    });
    expect(preview("Où en est Sahara ?")).toMatchObject({
      matchIds: ["Sahara"],
      status: "to-follow-up",
    });
    expect(preview("ouvre les relances")?.route).toBe("/dashboard/follow-ups");
    expect(preview("Résume mon pipeline")).toMatchObject({ matchIds: [] });
  });

  it("shows nothing for a question unrelated to the app", () => {
    expect(preview("Présente-toi, NAIA.")).toBeNull();
  });
});

describe("answerListQuestion", () => {
  const ask = (command: string) =>
    answerListQuestion(command, leads, now)?.response;

  it.each(["liste des meetings", "list des meetngs", "affiche les réunions"])(
    "lists the booked meetings, soonest first: %s",
    (command) => {
      expect(ask(command)).toBe(
        "2 meetings sont fixés :\n• Atlas — Karim (24 décembre)\n• Medina (20 janvier)",
      );
    },
  );

  it("filters by period", () => {
    expect(ask("quels sont les meetings de demain ?")).toBe(
      "1 meeting est fixé pour demain :\n• Atlas — Karim (24 décembre)",
    );
    expect(ask("liste des meetings aujourd'hui")).toBe(
      "Aucun meeting n'est fixé dans le CRM pour aujourd'hui.",
    );
  });

  it("lists late leads, leads to follow up and clients", () => {
    expect(ask("Quels leads sont en retard ?")).toContain("• Sahara");
    expect(ask("Quels sont les leads à relancer dans le CRM ?")).toContain(
      "1 lead est à relancer :\n• Sahara",
    );
    expect(ask("liste des clients")).toContain("4 clients sont dans le CRM");
  });

  it("leaves other requests to the assistant", () => {
    expect(ask("liste des leads du secteur santé")).toBeUndefined();
    expect(ask("crée un meeting avec Atlas demain")).toBeUndefined();
    expect(ask("montre le lead Atlas")).toBeUndefined();
  });

  it("says so when no CRM data is visible", () => {
    expect(answerListQuestion("liste des meetings", [])?.response).toContain(
      "connecté avec Google",
    );
  });
});
