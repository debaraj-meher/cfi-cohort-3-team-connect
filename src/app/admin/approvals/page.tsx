import { redirect } from "next/navigation";
import { AdminApprovalsClient } from "@/components/AdminApprovalsClient";
import { AdminShell } from "@/components/AdminShell";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminApprovalsPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [students, teams] = await Promise.all([
    repo.listStudents({ includeAdmins: false }),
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
            Student Approval Queue & Onboarding Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Students must verify their email first, then receive Admin approval before appearing in
            the Cohort 3 Directory.
          </p>
        </div>
        <AdminApprovalsClient initialStudents={students} teams={teams} />
      </div>
    </AdminShell>
  );
}
