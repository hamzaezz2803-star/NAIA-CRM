import { strToU8, zipSync } from "fflate";

import type { CrmLeadSummary } from "@/features/crm/contracts";
import {
  formatDay,
  stepStatusLabels,
  type Project,
} from "@/features/projects/project-data";

export const documentTypes = {
  proposal: "Proposition commerciale",
  plan: "Plan de projet",
} as const;

export type DocumentType = keyof typeof documentTypes;
export type DocumentSection = { body: string; title: string };

const TO_FILL = /\[À compléter[^\]]*\]/g;

/**
 * First draft from the CRM. Prices, dates and commitments are never invented,
 * and internal lead notes are never copied into a client document.
 */
export function buildDocumentSections(
  type: DocumentType,
  lead: CrmLeadSummary,
  project?: Project,
): DocumentSection[] {
  const client = lead.companyName || "le client";
  const contact = lead.contactName
    ? `${lead.contactName}${lead.contactJobTitle ? `, ${lead.contactJobTitle}` : ""}`
    : "[À compléter : interlocuteur]";
  const steps = project?.steps ?? [];

  if (type === "plan") {
    return [
      {
        title: "Projet",
        body: `Client : ${client}\nSujet : ${lead.topic}\nInterlocuteur : ${contact}\nResponsable Qarizmi : ${lead.assignedToName || "[À compléter : responsable]"}`,
      },
      { title: "Objectif", body: "[À compléter : résultat attendu]" },
      {
        title: "Étapes",
        body: steps.length
          ? steps
              .map(
                (step) =>
                  `• ${step.title} : ${step.dueDate ? formatDay(step.dueDate) : "[À compléter : date]"} (${stepStatusLabels[step.status].toLowerCase()})`,
              )
              .join("\n")
          : "[À compléter : étapes et dates]",
      },
      { title: "Livrables", body: "[À compléter : livrables]" },
      {
        title: "Risques et points d'attention",
        body: "[À compléter : risques]",
      },
    ];
  }

  return [
    {
      title: "Contexte",
      body: `Suite à nos échanges avec ${lead.contactName || client}, Qarizmi présente cette proposition à ${client} pour le sujet suivant : ${lead.topic}.\nInterlocuteur : ${contact}`,
    },
    { title: "Besoin", body: "[À compléter : besoin exprimé par le client]" },
    {
      title: "Notre proposition",
      body: "[À compléter : périmètre et livrables]",
    },
    {
      title: "Déroulement",
      body: "• Réunion de lancement\n• Cadrage du besoin\n• Réalisation\n• Tests avec le client\n• Livraison et formation\nDurée : [À compléter : durée]",
    },
    {
      title: "Budget",
      body: "[À compléter : montant HT et conditions de paiement]",
    },
    {
      title: "Prochaine étape",
      body: "Valider ensemble le périmètre, puis fixer la date de lancement.",
    },
  ];
}

export function countMissing(sections: DocumentSection[]) {
  return sections.reduce(
    (total, { body }) => total + (body.match(TO_FILL)?.length ?? 0),
    0,
  );
}

function escapeXml(text: string) {
  return (
    text
      // Control characters make Word reject the file.
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
  );
}

function paragraph(text: string, style?: string) {
  const properties = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
  return `<w:p>${properties}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const RELATIONSHIPS =
  "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const WORD_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml";

function wordStyle(id: string, name: string, format: string, spacing: string) {
  return `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${spacing}</w:pPr><w:rPr>${format}</w:rPr></w:style>`;
}

/** Editable Word file (.docx). */
export function buildDocx({
  sections,
  subtitle,
  title,
}: {
  sections: DocumentSection[];
  subtitle: string;
  title: string;
}): Uint8Array<ArrayBuffer> {
  const body = [
    paragraph(title, "Title"),
    paragraph(subtitle, "Subtitle"),
    ...sections.flatMap((section) => [
      paragraph(section.title, "Heading1"),
      ...section.body.split(/\r?\n/).map((line) => paragraph(line)),
    ]),
  ].join("");
  const files = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WORD_TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WORD_TYPE}.styles+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="${RELATIONSHIPS}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="${RELATIONSHIPS}"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    "word/document.xml": `${XML}<w:document xmlns:w="${WORD}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/styles.xml": `${XML}<w:styles xmlns:w="${WORD}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${wordStyle("Title", "Title", '<w:b/><w:color w:val="14293C"/><w:sz w:val="48"/>', '<w:spacing w:after="60"/>')}${wordStyle("Subtitle", "Subtitle", '<w:color w:val="8A6A2F"/><w:sz w:val="24"/>', '<w:spacing w:after="360"/>')}${wordStyle("Heading1", "heading 1", '<w:b/><w:color w:val="14293C"/><w:sz w:val="28"/>', '<w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="0"/>')}</w:styles>`,
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, content]) => [path, strToU8(content)]),
    ),
  );
}

export function buildFileName(type: DocumentType, client: string) {
  const name = client
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${documentTypes[type].replace(/\s+/g, "-")}_${name || "client"}.docx`;
}
