// @vitest-environment node

import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import type { CrmLeadSummary, CrmTask } from "@/features/crm/contracts";
import { buildProjects } from "@/features/projects/project-data";

import {
  buildDocumentSections,
  buildDocx,
  buildFileName,
  countMissing,
} from "./client-document";

const lead = {
  companyName: "Café & Fils",
  contactName: "Lina Berrada",
  id: "1",
  notes: "Client difficile, marge confidentielle",
  status: "won",
  topic: "Site web",
} as CrmLeadSummary;

describe("client document", () => {
  it("uses the CRM without inventing a price or leaking internal notes", () => {
    const sections = buildDocumentSections("proposal", lead);
    const text = sections.map(({ body }) => body).join("\n");
    expect(text).toContain("Café & Fils");
    expect(text).toContain("[À compléter : montant HT");
    expect(text).not.toContain("confidentielle");
    expect(countMissing(sections)).toBe(4);
  });

  it("puts the real project steps in the project plan", () => {
    const step = {
      createdAt: "2026-12-01",
      dueDate: "2026-12-30T12:00:00Z",
      id: "t",
      leadId: "1",
      status: "in-progress",
      title: "Cadrage",
    } as CrmTask;
    const [project] = buildProjects([lead], [step], "2026-12-24");
    const steps = buildDocumentSections("plan", lead, project)[2];
    expect(steps.body).toBe("• Cadrage : 30 décembre 2026 (en cours)");
  });

  it("creates a Word file with escaped text", () => {
    const files = unzipSync(
      buildDocx({
        sections: [{ body: "A < B\n\u0001fin", title: "Contexte" }],
        subtitle: "Café & Fils",
        title: "Proposition",
      }),
    );
    const xml = strFromU8(files["word/document.xml"]);
    expect(xml).toContain("Café &amp; Fils");
    expect(xml).toContain("A &lt; B");
    expect(xml).not.toContain("\u0001");
    expect(buildFileName("proposal", "Café & Fils")).toBe(
      "Proposition-commerciale_Cafe-Fils.docx",
    );
  });
});
