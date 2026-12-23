import type {
  CrmLeadSummary,
  CrmTask,
  CrmTaskStatus,
} from "@/features/crm/contracts";

export type ProjectHealth = "to-plan" | "on-track" | "late" | "done";

/** A won lead and the CRM tasks linked to it. */
export type Project = {
  doneCount: number;
  health: ProjectHealth;
  id: string;
  name: string;
  owner?: string;
  progress: number;
  steps: CrmTask[];
  topic: string;
};

export const projectHealthLabels: Record<ProjectHealth, string> = {
  "to-plan": "À planifier",
  "on-track": "Dans les temps",
  late: "En retard",
  done: "Terminé",
};

export const stepStatusLabels: Record<CrmTaskStatus, string> = {
  todo: "À faire",
  "in-progress": "En cours",
  done: "Terminé",
};

const standardSteps = [
  { days: 3, title: "Réunion de lancement" },
  { days: 10, title: "Cadrage du besoin" },
  { days: 30, title: "Réalisation" },
  { days: 40, title: "Tests avec le client" },
  { days: 45, title: "Livraison et formation" },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Casablanca",
});

/** Calendar day in Morocco, as YYYY-MM-DD. */
export function toDay(date: Date) {
  return dayFormat.format(date);
}

export function formatDay(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Casablanca",
    year: "numeric",
  }).format(new Date(value));
}

export function isStepLate(step: CrmTask, today: string) {
  return (
    step.status !== "done" &&
    Boolean(step.dueDate) &&
    toDay(new Date(step.dueDate!)) < today
  );
}

function getHealth(steps: CrmTask[], today: string): ProjectHealth {
  if (steps.length === 0) return "to-plan";
  if (steps.every((step) => step.status === "done")) return "done";
  return steps.some((step) => isStepLate(step, today)) ? "late" : "on-track";
}

export function buildProjects(
  leads: CrmLeadSummary[],
  tasks: CrmTask[],
  today: string,
): Project[] {
  return leads
    .filter((lead) => lead.status === "won")
    .map((lead) => {
      const steps = tasks
        // The next commercial action is already managed in the pipeline.
        .filter(
          (task) =>
            task.leadId === lead.id && task.taskKind !== "lead-next-action",
        )
        .sort(
          (a, b) =>
            (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
            a.createdAt.localeCompare(b.createdAt),
        );
      const doneCount = steps.filter((step) => step.status === "done").length;
      return {
        doneCount,
        health: getHealth(steps, today),
        id: lead.id,
        name: lead.companyName || lead.topic,
        owner: lead.assignedToName,
        progress: steps.length
          ? Math.round((doneCount / steps.length) * 100)
          : 0,
        steps,
        topic: lead.topic,
      };
    });
}

/** Usual delivery steps, dated from today and editable afterwards. */
export function buildStandardSteps(today: string) {
  const start = Date.parse(`${today}T12:00:00Z`);
  return standardSteps.map(({ days, title }) => ({
    dueDate: new Date(start + days * DAY_MS).toISOString(),
    title,
  }));
}
