import { redirect } from "next/navigation";
import { AdminLeadersClient } from "@/components/AdminLeadersClient";
import { AdminShell } from "@/components/AdminShell";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminLeadersPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [applications, teams] = await Promise.all([
    repo.listTeamLeaderApplications("all"),
    repo.listTeams(),
  ]);

  return (
    <AdminShell
      session={session}
      dataDriver={getDataDriver()}
      emailDriver={getEmailDriver()}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Team Leader Applications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Any student can apply to become a Team Leader. Review applications and appoint one
            Team Leader per Cohort 3 team.
          </p>
        </div>
        <AdminLeadersClient initialApplications={applications} teams={teams} />
      </div>
    </AdminShell>
  );
}
