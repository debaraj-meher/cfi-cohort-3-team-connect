import { redirect } from "next/navigation";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { StudentPortalClient } from "@/components/StudentPortalClient";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function StudentPortalPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role === "admin") {
    redirect("/admin");
  }

  const repo = getRepository();
  const student = await repo.getStudentById(session.id);
  if (!student) {
    redirect("/login");
  }

  const allApps = await repo.listTeamLeaderApplications("all");
  const myApplications = allApps.filter((a) => a.studentId === student.id);
  const teams = await repo.listTeams();
  const teammates = student.assignedTeamId
    ? await repo.listStudents({
        teamId: student.assignedTeamId,
        onlyDirectoryApproved: true,
      })
    : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        <StudentPortalClient
          initialStudent={student}
          initialApplications={myApplications}
          teammates={teammates}
          teams={teams}
        />
      </main>
      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
