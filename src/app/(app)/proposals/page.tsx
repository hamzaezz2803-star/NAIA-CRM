import { redirect } from "next/navigation";
import { Suspense } from "react";

import { fetchLeadsAction, fetchTasksAction } from "@/features/crm/actions";
import { DocumentBuilder } from "@/features/documents/document-builder";
import { fetchMayaPitchQueueAction } from "@/features/maya/actions";
import { MayaPitchQueue } from "@/features/maya/maya-pitch-queue";
import { toDay } from "@/features/projects/project-data";
import { getAppSession } from "@/platform/auth/session";
import { hasPermission } from "@/platform/core/permissions";

export default async function ProposalsPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string | string[]; type?: string | string[] }>;
}) {
  const session = await getAppSession();
  if (
    !hasPermission(session.user.role, { module: "proposals", action: "read" })
  ) {
    redirect("/dashboard");
  }

  const [{ lead, type }, leads, tasks] = await Promise.all([
    searchParams,
    fetchLeadsAction(),
    fetchTasksAction(),
  ]);

  return (
    <div className="space-y-8">
      <DocumentBuilder
        initialLeadId={typeof lead === "string" ? lead : undefined}
        initialType={type === "plan" ? "plan" : "proposal"}
        leads={leads}
        tasks={tasks}
        today={toDay(new Date())}
      />
      <details className="rounded-xl border border-[var(--maison-border)] bg-[var(--maison-card)] p-5">
        <summary className="cursor-pointer text-sm font-semibold text-[var(--maison-text-primary)]">
          Pitch PowerPoint (modèle Qarizmi dans Drive)
        </summary>
        <div className="mt-5">
          {/* Drive is slow to answer: never hold back the page for it. */}
          <Suspense fallback={<p className="text-sm">Lecture de Drive…</p>}>
            <MayaPitchSection />
          </Suspense>
        </div>
      </details>
    </div>
  );
}

async function MayaPitchSection() {
  return <MayaPitchQueue result={await fetchMayaPitchQueueAction()} />;
}
