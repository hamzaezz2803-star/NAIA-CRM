import { describe, expect, it } from "vitest";

import type { CrmLeadSummary, CrmTask } from "@/features/crm/contracts";

import { buildProjects, buildStandardSteps } from "./project-data";

const lead = (id: string, status: CrmLeadSummary["status"] = "won") =>
  ({ id, companyName: id, status, topic: "Site web" }) as CrmLeadSummary;
const task = (leadId: string, values: Partial<CrmTask> = {}) =>
  ({
    id: `${leadId}-${values.title}`,
    createdAt: "2026-12-01",
    leadId,
    status: "todo",
    ...values,
  }) as CrmTask;
const today = "2026-12-24";

describe("buildProjects", () => {
  it("turns only won leads into projects", () => {
    const projects = buildProjects(
      [lead("Atlas"), lead("Medina", "proposal-sent")],
      [],
      today,
    );
    expect(projects).toHaveLength(1);
    expect(projects[0]).toMatchObject({ health: "to-plan", progress: 0 });
  });

  it("computes progress and health from the linked tasks", () => {
    const [late, onTrack, done] = buildProjects(
      [lead("A"), lead("B"), lead("C")],
      [
        task("A", { dueDate: "2026-12-23T12:00:00Z", title: "2" }),
        task("A", {
          dueDate: "2026-12-10T12:00:00Z",
          status: "done",
          title: "1",
        }),
        task("B", { dueDate: "2026-12-24T12:00:00Z", title: "today" }),
        task("C", {
          dueDate: "2026-12-10T12:00:00Z",
          status: "done",
          title: "1",
        }),
      ],
      today,
    );
    expect(late).toMatchObject({ doneCount: 1, health: "late", progress: 50 });
    expect(late.steps.map((step) => step.title)).toEqual(["1", "2"]);
    expect(onTrack.health).toBe("on-track");
    expect(done).toMatchObject({ health: "done", progress: 100 });
  });

  it("ignores the commercial next action of the lead", () => {
    const [project] = buildProjects(
      [lead("A")],
      [task("A", { taskKind: "lead-next-action", title: "Relancer" })],
      today,
    );
    expect(project.steps).toEqual([]);
  });

  it("dates the standard steps from today", () => {
    const steps = buildStandardSteps(today);
    expect(steps).toHaveLength(5);
    expect(steps[0].dueDate).toBe("2026-12-27T12:00:00.000Z");
  });
});
