import type { CrmLeadStatus, CrmLeadSummary } from "@/features/crm/contracts";

import { normalizePersonalQuery } from "./personal-query-intents";

const TIME_ZONE = "Africa/Casablanca";
const MAX_LIST_ITEMS = 12;

type Destination = { keywords: string[]; label: string; route: string };

const destinations: Destination[] = [
  {
    keywords: ["pipeline", "pipelines", "crm", "leads", "lead", "opportunites"],
    label: "le pipeline",
    route: "/dashboard/leads",
  },
  {
    keywords: ["clients", "client"],
    label: "les clients",
    route: "/dashboard/clients",
  },
  {
    keywords: ["relances", "relance", "followups", "follow"],
    label: "les relances",
    route: "/dashboard/follow-ups",
  },
  {
    keywords: ["historique"],
    label: "l'historique des meetings",
    route: "/meetings/history",
  },
  {
    keywords: ["meetings", "meeting", "reunions", "reunion", "rdv", "rendez"],
    label: "les meetings",
    route: "/meetings",
  },
  {
    keywords: ["taches", "tache", "tasks"],
    label: "les tâches",
    route: "/dashboard/tasks",
  },
  { keywords: ["todo"], label: "la to-do", route: "/dashboard/todo" },
  {
    keywords: ["documents", "document"],
    label: "les documents",
    route: "/dashboard/documents",
  },
  {
    keywords: ["drive", "drives", "dossiers"],
    label: "les dossiers Drive",
    route: "/dashboard/drives",
  },
  {
    keywords: ["notifications", "notification"],
    label: "les notifications",
    route: "/dashboard/notifications",
  },
  {
    keywords: ["projets", "projet", "projects"],
    label: "les projets",
    route: "/projects",
  },
  {
    keywords: ["finance", "finances"],
    label: "la finance",
    route: "/finance",
  },
  { keywords: ["rh", "hr"], label: "les RH", route: "/hr" },
  {
    keywords: ["propositions", "proposals", "pitch"],
    label: "les propositions",
    route: "/proposals",
  },
  {
    keywords: ["integrations", "integration"],
    label: "les intégrations",
    route: "/integrations",
  },
  {
    keywords: ["automations", "automatisations"],
    label: "les automatisations",
    route: "/automations",
  },
  {
    keywords: ["parametres", "reglages", "settings"],
    label: "les paramètres",
    route: "/settings",
  },
  {
    keywords: ["dashboard", "accueil", "tableau"],
    label: "le dashboard",
    route: "/dashboard",
  },
];

/** True when the words are equal or one typing mistake apart ("pipline"). */
function isSameWord(word: string, expected: string) {
  if (word === expected) return true;
  if (expected.length < 5 || Math.abs(word.length - expected.length) > 1) {
    return false;
  }
  let start = 0;
  while (start < word.length && word[start] === expected[start]) start += 1;
  let end = 0;
  while (
    end < Math.min(word.length, expected.length) - start &&
    word.at(-1 - end) === expected.at(-1 - end)
  ) {
    end += 1;
  }
  return Math.max(word.length, expected.length) - start - end <= 1;
}

const matchesAny = (word: string, expected: string[]) =>
  expected.some((candidate) => isSameWord(word, candidate));

/** Page the user asks to open ("redirige-moi vers le pipeline"), if any. */
export function resolveNavigation(
  command: string,
): Pick<Destination, "label" | "route"> | null {
  const text = normalizePersonalQuery(command);
  const asksToGo =
    /\b(r[ei]d[ei]r[ei]\w*|ouvre|ouvrir|ouvrez|open|emmene\w*|amene\w*|navigu?e\w*|go to|(va|vas|aller|acceder|accede|retourne|retourner) (a|au|aux|dans|sur|vers))\b/.test(
      text,
    ) || /\b(affiche|montre|voir)\b.*\bpage\b/.test(text);
  // "Ouvre une opportunité" and "ouvre un lead" are creations.
  const asksToCreate = /\b(un|une|nouveau|nouvelle|cree|creer|ajoute)\b/.test(
    text,
  );
  if (!asksToGo || asksToCreate) return null;

  for (const word of text.split(" ")) {
    const destination = destinations.find(({ keywords }) =>
      matchesAny(word, keywords),
    );
    if (destination) {
      return { label: destination.label, route: destination.route };
    }
  }
  return null;
}

type ListTopic = {
  agentId: "crm" | "meetings";
  empty: string;
  filter: (lead: CrmLeadSummary, now: Date) => boolean;
  keywords: string[];
  plural: string;
  /** Page showing this list; the pipeline by default. */
  route?: string;
  singular: string;
  /** Pipeline column holding this list. */
  status?: CrmLeadStatus;
};

const hasStatus = (status: CrmLeadStatus) => (lead: CrmLeadSummary) =>
  lead.status === status;
const isOpen = (lead: CrmLeadSummary) =>
  lead.status !== "won" && lead.status !== "dead-end";

// The first topic found wins: precise ones come before "leads" and "clients".
const listTopics: ListTopic[] = [
  {
    agentId: "crm",
    empty: "Aucun lead n'est en retard.",
    filter: (lead, now) =>
      isOpen(lead) &&
      !lead.nextActionCompletedAt &&
      Boolean(lead.leadDate) &&
      dayOf(new Date(lead.leadDate!)) < dayOf(now),
    keywords: ["retard", "retards"],
    plural: "leads sont en retard",
    singular: "lead est en retard",
  },
  {
    agentId: "meetings",
    empty: "Aucun meeting n'est fixé dans le CRM.",
    filter: hasStatus("meeting-booked"),
    route: "/meetings",
    keywords: ["meetings", "meeting", "reunions", "reunion", "rdv", "rendez"],
    plural: "meetings sont fixés",
    singular: "meeting est fixé",
  },
  {
    agentId: "crm",
    empty: "Aucun lead n'est à relancer.",
    filter: hasStatus("to-follow-up"),
    status: "to-follow-up",
    keywords: ["relancer", "relances", "relance"],
    plural: "leads sont à relancer",
    singular: "lead est à relancer",
  },
  {
    agentId: "crm",
    empty: "Aucun lead n'est à contacter.",
    filter: hasStatus("lead-to-contact"),
    status: "lead-to-contact",
    keywords: ["contacter"],
    plural: "leads sont à contacter",
    singular: "lead est à contacter",
  },
  {
    agentId: "crm",
    empty: "Aucun lead n'est au statut Contacté.",
    filter: hasStatus("contacted"),
    status: "contacted",
    keywords: ["contactes", "contacte"],
    plural: "leads sont contactés",
    singular: "lead est contacté",
  },
  {
    agentId: "crm",
    empty: "Aucune proposition n'est en attente.",
    filter: hasStatus("proposal-sent"),
    status: "proposal-sent",
    keywords: ["propositions", "proposition", "propales", "propale", "offres"],
    plural: "propositions sont envoyées",
    singular: "proposition est envoyée",
  },
  {
    agentId: "crm",
    empty: "Aucune opportunité n'est encore gagnée.",
    filter: hasStatus("won"),
    status: "won",
    keywords: ["gagnes", "gagnees", "gagne", "gagnee"],
    plural: "opportunités sont gagnées",
    singular: "opportunité est gagnée",
  },
  {
    agentId: "crm",
    empty: "Aucun client n'est enregistré.",
    filter: (lead) => Boolean(lead.companyName),
    route: "/dashboard/clients",
    keywords: ["clients", "client", "entreprises", "societes"],
    plural: "clients sont dans le CRM",
    singular: "client est dans le CRM",
  },
  {
    agentId: "crm",
    empty: "Aucun lead n'est actif.",
    filter: isOpen,
    keywords: ["leads", "lead", "opportunites", "opportunite", "prospects"],
    plural: "leads sont actifs",
    singular: "lead est actif",
  },
];

const listWords = [
  ...["liste", "list", "lister", "listes", "montre", "affiche", "donne"],
  ...["quels", "quelles", "quel", "quelle", "voir", "show", "which"],
];
const periodWords = ["aujourd", "hui", "demain", "semaine", "today", "week"];
// Any other word ("santé", "Atlas") is a filter this module does not know:
// the question then goes on to the general assistant.
const neutralWords = new Set(
  (
    "a actifs ai all au aux avec avoir ce ces cette crm dans de des donner du " +
    "en est et ete fixe fixes fixees il je la le les ma me mes moi mon montrer " +
    "naia nos notre of on ont peux pipeline planifies plait please pour " +
    "prevu prevus prochains qui s sont stp svp sur te the tous tout toute " +
    "toutes tu un une venir veux vous y envoyees envoyes attente"
  ).split(" "),
);

export type ListAnswer = { agentId: "crm" | "meetings"; response: string };

function parseListQuestion(command: string, now: Date) {
  const words = normalizePersonalQuery(command).split(" ");
  const topic = listTopics.find(({ keywords }) =>
    words.some((word) => matchesAny(word, keywords)),
  );
  if (!topic || !words.some((word) => listWords.includes(word))) return null;

  const allTopicWords = listTopics.flatMap(({ keywords }) => keywords);
  const isUnderstood = words.every(
    (word) =>
      neutralWords.has(word) ||
      listWords.includes(word) ||
      periodWords.includes(word) ||
      word === "vous" ||
      matchesAny(word, allTopicWords),
  );
  return isUnderstood ? { period: getPeriod(words, now), topic } : null;
}

/** Leads of the list, soonest first. */
function selectLeads(
  crmLeads: CrmLeadSummary[],
  { period, topic }: NonNullable<ReturnType<typeof parseListQuestion>>,
  now: Date,
) {
  return crmLeads
    .filter((lead) => topic.filter(lead, now))
    .filter(
      (lead) =>
        !period ||
        (lead.leadDate &&
          dayOf(new Date(lead.leadDate)) >= period.from &&
          dayOf(new Date(lead.leadDate)) <= period.to),
    )
    .sort((a, b) => (a.leadDate ?? "9999").localeCompare(b.leadDate ?? "9999"));
}

/** Real CRM list asked by the user ("liste des meetings"), if any. */
export function answerListQuestion(
  command: string,
  crmLeads: CrmLeadSummary[],
  now = new Date(),
): ListAnswer | null {
  const question = parseListQuestion(command, now);
  if (!question) return null;

  const { period, topic } = question;
  if (crmLeads.length === 0) {
    return {
      agentId: topic.agentId,
      response:
        "Je ne vois aucune donnée dans le CRM. Vérifie que tu es connecté avec Google.",
    };
  }

  const leads = selectLeads(crmLeads, question, now);
  const suffix = period ? ` ${period.label}` : "";
  if (leads.length === 0) {
    return {
      agentId: topic.agentId,
      response: topic.empty.replace(/\.$/, `${suffix}.`),
    };
  }

  const lines = [...new Set(leads.map(formatLead))];
  const hidden = lines.length - MAX_LIST_ITEMS;
  return {
    agentId: topic.agentId,
    response: [
      `${lines.length} ${lines.length > 1 ? topic.plural : topic.singular}${suffix} :`,
      ...lines.slice(0, MAX_LIST_ITEMS),
      ...(hidden > 0 ? [`• et ${hidden} de plus dans le pipeline`] : []),
    ].join("\n"),
  };
}

function getPeriod(words: string[], now: Date) {
  const day = (offset: number) =>
    dayOf(new Date(now.getTime() + offset * 86_400_000));
  if (words.includes("demain")) {
    return { from: day(1), label: "pour demain", to: day(1) };
  }
  if (words.includes("aujourd") || words.includes("today")) {
    return { from: day(0), label: "pour aujourd'hui", to: day(0) };
  }
  if (words.includes("semaine") || words.includes("week")) {
    return { from: day(0), label: "dans les 7 jours", to: day(7) };
  }
  return null;
}

/** Calendar day in Morocco as YYYY-MM-DD, comparable as text. */
function dayOf(date: Date) {
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
}

function formatLead(lead: CrmLeadSummary) {
  const name = lead.companyName || lead.topic;
  const contact = lead.contactName ? ` — ${lead.contactName}` : "";
  const date = lead.leadDate ? new Date(lead.leadDate) : null;
  const when =
    date && !Number.isNaN(date.getTime())
      ? ` (${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: TIME_ZONE }).format(date)})`
      : "";
  return `• ${name}${contact}${when}`;
}

export type SearchPreview = {
  label: string;
  /** Leads NAIA found; empty when it reads the whole page. */
  matchIds: string[];
  route: string;
  /** Pipeline column being read. */
  status?: CrmLeadStatus;
};

/** Page and leads concerned by a question, to show where NAIA looks. */
export function resolveSearchPreview(
  command: string,
  crmLeads: CrmLeadSummary[],
  now = new Date(),
): SearchPreview | null {
  const navigation = resolveNavigation(command);
  if (navigation) return { ...navigation, matchIds: [] };

  const pipeline = { label: "le pipeline", route: "/dashboard/leads" };
  const text = normalizePersonalQuery(command);
  if (/\bperdue?s?\b/.test(text)) {
    const lost = crmLeads.filter(hasStatus("dead-end"));
    return {
      ...pipeline,
      matchIds: lost.map((lead) => lead.id),
      status: "dead-end",
    };
  }

  const question = parseListQuestion(command, now);
  if (question) {
    const matchIds = selectLeads(crmLeads, question, now).map(({ id }) => id);
    const { route = pipeline.route, status } = question.topic;
    const page = destinations.find((item) => item.route === route)!;
    return { label: page.label, matchIds, route, status };
  }

  const mentioned = crmLeads.filter((lead) => {
    const company = normalizePersonalQuery(lead.companyName ?? "");
    return company.length > 2 && text.includes(company);
  });
  if (mentioned.length > 0) {
    return {
      ...pipeline,
      matchIds: mentioned.map((lead) => lead.id),
      status: mentioned[0].status,
    };
  }

  for (const word of text.split(" ")) {
    if (/^(commercial|priorite)/.test(word)) {
      return { ...pipeline, matchIds: [] };
    }
    const page = destinations.find(({ keywords }) =>
      matchesAny(word, keywords),
    );
    if (page) return { label: page.label, matchIds: [], route: page.route };
  }
  return null;
}
