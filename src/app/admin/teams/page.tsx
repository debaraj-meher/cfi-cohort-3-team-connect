import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { AdminTeamsClient } from "@/components/AdminTeamsClient";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminTeamsPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [teams, students, settings] = await Promise.all([
    repo.listTeams(),
    repo.listStudents({ includeAdmins: false }),
    repo.getCohortSettings(),
  ]);

  return (
    <AdminShell
      session={session}
      dataDriver={getDataDriver()}
      emailDriver={getEmailDriver()}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              40-Team Management (Target: 8–10 Students per Team)
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage all 40 Cohort 3 teams, assign verified & approved students, and appoint Team
              Leaders.
            </p>
          </div>
          <a
            href="/api/teams?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export All 40 Teams CSV
          </a>
        </div>
        <AdminTeamsClient
          initialTeams={teams}
          initialStudents={students}
          initialTargetTeamsCount={settings.targetTeamsCount}
        />
      </div>
    </AdminShell>
  );
}
