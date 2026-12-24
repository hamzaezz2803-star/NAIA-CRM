"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, ListPlus, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

import {
  createTaskAction,
  deleteTaskAction,
  updateTaskStatusAction,
} from "@/features/crm/actions";
import type {
  CrmLeadSummary,
  CrmTask,
  CrmTaskStatus,
} from "@/features/crm/contracts";

import {
  buildProjects,
  buildStandardSteps,
  formatDay,
  isStepLate,
  projectHealthLabels,
  stepStatusLabels,
  type Project,
  type ProjectHealth,
} from "./project-data";

const healthStyles: Record<ProjectHealth, string> = {
  "to-plan": "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  "on-track": "bg-blue-500/15 text-blue-800 dark:text-blue-300",
  late: "bg-red-500/15 text-red-800 dark:text-red-300",
  done: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
};

const fieldClass =
  "h-9 rounded-lg border border-[var(--maison-border)] bg-[var(--maison-page)] px-3 text-sm text-[var(--maison-text-primary)]";
const secondaryButtonClass =
  "inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--maison-border)] px-3 text-xs font-semibold text-[var(--maison-text-primary)] transition hover:border-[var(--maison-brass)] disabled:opacity-50";
const primaryButtonClass =
  "inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--maison-brass)] px-3 text-xs font-bold text-[var(--maison-brass-text)] transition hover:bg-[var(--maison-brass-hover)] disabled:opacity-50";

export function ProjectBoard({
  initialTasks,
  leads,
  today,
}: {
  initialTasks: CrmTask[];
  leads: CrmLeadSummary[];
  today: string;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const projects = useMemo(
    () => buildProjects(leads, tasks, today),
    [leads, tasks, today],
  );
  const selected =
    projects.find((project) => project.id === selectedId) ?? projects[0];

  /** Runs one save at a time and always reports a failure. */
  async function save(work: () => Promise<void>) {
    setIsSaving(true);
    try {
      await work();
    } catch (error) {
      toast.error(
        `Non enregistré : ${error instanceof Error ? error.message : "erreur inconnue"}`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function createStep(leadId: string, title: string, dueDate?: string) {
    const result = await createTaskAction({ dueDate, leadId, title });
    if (!result.success || !result.task) {
      throw new Error(result.error ?? "création refusée");
    }
    const { task } = result;
    setTasks((current) => [...current, task]);
  }

  const addStandardSteps = (project: Project) =>
    save(async () => {
      for (const step of buildStandardSteps(today)) {
        await createStep(project.id, step.title, step.dueDate);
      }
      toast.success("Plan de projet créé.");
    });

  const changeStatus = (step: CrmTask, status: CrmTaskStatus) =>
    save(async () => {
      const result = await updateTaskStatusAction(step.id, status);
      if (!result.success) throw new Error(result.error);
      setTasks((current) =>
        current.map((task) =>
          task.id === step.id ? { ...task, status } : task,
        ),
      );
    });

  const removeStep = (step: CrmTask) => {
    if (!window.confirm(`Supprimer l'étape « ${step.title} » ?`)) return;
    void save(async () => {
      const result = await deleteTaskAction(step.id);
      if (!result.success) throw new Error(result.error);
      setTasks((current) => current.filter((task) => task.id !== step.id));
    });
  };

  const totals = [
    { label: "Projets", value: projects.length },
    {
      label: "En retard",
      value: projects.filter((project) => project.health === "late").length,
    },
    {
      label: "Terminés",
      value: projects.filter((project) => project.health === "done").length,
    },
  ];

  return (
    <div className="space-y-6 text-[var(--maison-text-primary)]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--maison-border)] pb-4">
        <div>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-semibold">
            Projets
          </h1>
          <p className="mt-1 text-sm text-[var(--maison-text-secondary)]">
            Chaque lead gagné devient un projet à livrer.
          </p>
        </div>
        <dl className="flex gap-6">
          {totals.map(({ label, value }) => (
            <div className="flex flex-col-reverse text-right" key={label}>
              <dt className="text-xs text-[var(--maison-text-secondary)]">
                {label}
              </dt>
              <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </header>

      {selected ? (
        <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="space-y-2">
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  aria-pressed={project.id === selected.id}
                  className="w-full rounded-xl border border-[var(--maison-border)] bg-[var(--maison-card)] p-4 text-left transition hover:border-[var(--maison-brass)] aria-pressed:border-[var(--maison-brass)] aria-pressed:shadow-sm"
                  onClick={() => setSelectedId(project.id)}
                  type="button"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold">
                      {project.name}
                    </span>
                    <HealthBadge health={project.health} />
                  </span>
                  <span className="mt-1 block truncate text-xs text-[var(--maison-text-secondary)]">
                    {project.topic}
                  </span>
                  <ProgressBar project={project} />
                </button>
              </li>
            ))}
          </ul>

          <section
            aria-label={`Projet ${selected.name}`}
            className="rounded-xl border border-[var(--maison-border)] bg-[var(--maison-card)] p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{selected.name}</h2>
                <p className="mt-1 text-sm text-[var(--maison-text-secondary)]">
                  {selected.topic}
                  {selected.owner ? ` · Responsable : ${selected.owner}` : ""}
                </p>
              </div>
              <Link
                className={secondaryButtonClass}
                href={`/proposals?lead=${encodeURIComponent(selected.id)}&type=plan`}
              >
                <FileText aria-hidden="true" className="h-4 w-4" />
                Créer le document
              </Link>
            </div>

            {selected.steps.length ? (
              <ul className="mt-5 divide-y divide-[var(--maison-border)] border-y border-[var(--maison-border)]">
                {selected.steps.map((step) => (
                  <li
                    className="flex flex-wrap items-center gap-3 py-3"
                    key={step.id}
                  >
                    <div className="min-w-0 flex-1 basis-48">
                      <p
                        className={`text-sm font-medium ${step.status === "done" ? "line-through opacity-60" : ""}`}
                      >
                        {step.title}
                      </p>
                      <p
                        className={`text-xs ${isStepLate(step, today) ? "font-semibold text-red-700 dark:text-red-300" : "text-[var(--maison-text-secondary)]"}`}
                      >
                        {step.dueDate
                          ? `${isStepLate(step, today) ? "En retard, prévu le" : "Prévu le"} ${formatDay(step.dueDate)}`
                          : "Sans date"}
                      </p>
                    </div>
                    <select
                      aria-label={`Statut de ${step.title}`}
                      className={fieldClass}
                      disabled={isSaving}
                      onChange={(event) =>
                        void changeStatus(
                          step,
                          event.target.value as CrmTaskStatus,
                        )
                      }
                      value={step.status}
                    >
                      {Object.entries(stepStatusLabels).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                    <button
                      aria-label={`Supprimer ${step.title}`}
                      className="rounded-md p-2 text-[var(--maison-text-secondary)] transition hover:text-red-700 disabled:opacity-50"
                      disabled={isSaving}
                      onClick={() => removeStep(step)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-5 rounded-lg border border-dashed border-[var(--maison-border)] p-6 text-center">
                <p className="text-sm text-[var(--maison-text-secondary)]">
                  Ce projet n&apos;a pas encore d&apos;étapes.
                </p>
                <button
                  className={`${primaryButtonClass} mt-4`}
                  disabled={isSaving}
                  onClick={() => void addStandardSteps(selected)}
                  type="button"
                >
                  <ListPlus aria-hidden="true" className="h-4 w-4" />
                  {isSaving ? "Création…" : "Créer le plan type (5 étapes)"}
                </button>
              </div>
            )}

            <StepForm
              isSaving={isSaving}
              key={selected.id}
              onAdd={(title, dueDate) =>
                save(() => createStep(selected.id, title, dueDate))
              }
            />
          </section>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--maison-border)] bg-[var(--maison-card)] px-6 py-14 text-center">
          <h2 className="font-semibold">Aucun projet pour le moment</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--maison-text-secondary)]">
            Passe un lead en « Gagné » dans le pipeline : il apparaîtra ici. Si
            tu as déjà des leads gagnés, vérifie que tu es connecté avec Google.
          </p>
          <Link
            className={`${primaryButtonClass} mt-5`}
            href="/dashboard/leads"
          >
            Ouvrir le pipeline
          </Link>
        </div>
      )}
    </div>
  );
}

function HealthBadge({ health }: { health: ProjectHealth }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${healthStyles[health]}`}
    >
      {projectHealthLabels[health]}
    </span>
  );
}

function ProgressBar({ project }: { project: Project }) {
  return (
    <span className="mt-3 flex items-center gap-3 text-xs tabular-nums text-[var(--maison-text-secondary)]">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--maison-border)]">
        <span
          className="block h-full rounded-full bg-[var(--maison-brass)] transition-[width] duration-300"
          style={{ width: `${project.progress}%` }}
        />
      </span>
      {project.doneCount}/{project.steps.length} étapes
    </span>
  );
}

function StepForm({
  isSaving,
  onAdd,
}: {
  isSaving: boolean;
  onAdd: (title: string, dueDate?: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");

  return (
    <form
      className="mt-5 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        void onAdd(title, dueDate ? `${dueDate}T12:00:00Z` : undefined);
        setTitle("");
        setDueDate("");
      }}
    >
      <input
        aria-label="Nouvelle étape"
        className={`${fieldClass} min-w-0 flex-1 basis-48`}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ajouter une étape"
        value={title}
      />
      <input
        aria-label="Date prévue"
        className={fieldClass}
        onChange={(event) => setDueDate(event.target.value)}
        type="date"
        value={dueDate}
      />
      <button
        className={primaryButtonClass}
        disabled={isSaving || !title.trim()}
        type="submit"
      >
        <Plus aria-hidden="true" className="h-4 w-4" />
        Ajouter
      </button>
    </form>
  );
}
