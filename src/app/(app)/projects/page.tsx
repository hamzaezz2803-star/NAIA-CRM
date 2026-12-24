import { fetchLeadsAction, fetchTasksAction } from "@/features/crm/actions";
import { ProjectBoard } from "@/features/projects/project-board";
import { toDay } from "@/features/projects/project-data";

export default async function ProjectsPage() {
  const [leads, tasks] = await Promise.all([
    fetchLeadsAction(),
    fetchTasksAction(),
  ]);

  return (
    <ProjectBoard
      initialTasks={tasks}
      leads={leads}
      today={toDay(new Date())}
    />
  );
}
