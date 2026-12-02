import { Download } from "lucide-react";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { TeamsDiscoveryClient } from "@/components/TeamsDiscoveryClient";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function PublicTeamsPage() {
  const session = await getCurrentSession();
  const repo = getRepository();
  const [teams, currentStudent] = await Promise.all([
    repo.listTeams(),
    session && session.role === "student"
      ? repo.getStudentById(session.id)
      : Promise.resolve(null),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              {teams.length} Teams • 8–10 Students Each
            </span>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Explore Cohort 3 Teams
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Select up to ONE preferred team. Final team placement is confirmed by Admin.
            </p>
          </div>
          <a
            href="/api/teams?format=csv"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export Teams CSV
          </a>
        </div>

        <TeamsDiscoveryClient
          teams={teams}
          session={session}
          currentPreferredTeamId={currentStudent?.preferredTeamId ?? null}
          currentAssignedTeamId={currentStudent?.assignedTeamId ?? null}
        />
      </main>
      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
