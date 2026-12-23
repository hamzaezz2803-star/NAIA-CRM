import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createTaskAction,
  updateTaskStatusAction,
} from "@/features/crm/actions";
import type { CrmLeadSummary } from "@/features/crm/contracts";

import { ProjectBoard } from "./project-board";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("react-hot-toast", () => ({
  default: { error: toastError, success: vi.fn() },
}));
vi.mock("@/features/crm/actions", () => ({
  createTaskAction: vi.fn(),
  deleteTaskAction: vi.fn(),
  updateTaskStatusAction: vi.fn(),
}));

const leads = [
  { companyName: "Atlas", id: "1", status: "won", topic: "Site web" },
] as CrmLeadSummary[];

function renderBoard() {
  render(<ProjectBoard initialTasks={[]} leads={leads} today="2026-12-24" />);
}

describe("ProjectBoard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createTaskAction).mockImplementation(async (input) => ({
      success: true,
      task: {
        createdAt: "2026-12-24",
        dueDate: input.dueDate,
        id: input.title,
        leadId: input.leadId,
        organizationId: "o",
        status: "todo",
        title: input.title,
        updatedAt: "2026-12-24",
      },
    }));
  });

  it("creates the standard plan and saves the progress", async () => {
    vi.mocked(updateTaskStatusAction).mockResolvedValue({ success: true });
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: /plan type/ }));
    expect(await screen.findByText("0/5 étapes")).toBeInTheDocument();
    expect(createTaskAction).toHaveBeenCalledTimes(5);

    const status = screen.getByLabelText("Statut de Réunion de lancement");
    await waitFor(() => expect(status).toBeEnabled());
    fireEvent.change(status, { target: { value: "done" } });
    expect(await screen.findByText("1/5 étapes")).toBeInTheDocument();
    expect(updateTaskStatusAction).toHaveBeenCalledWith(
      "Réunion de lancement",
      "done",
    );
  });

  it("does not show a step that could not be saved", async () => {
    vi.mocked(createTaskAction).mockResolvedValue({
      error: "Not authenticated",
      success: false,
    });
    renderBoard();
    fireEvent.change(screen.getByLabelText("Nouvelle étape"), {
      target: { value: "Audit" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.queryByText("Audit")).not.toBeInTheDocument();
  });
});
