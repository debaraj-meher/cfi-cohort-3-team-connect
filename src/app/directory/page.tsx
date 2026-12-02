import { DirectoryClient } from "@/components/DirectoryClient";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { PublicDirectoryStudent } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function DirectoryPage() {
  const session = await getCurrentSession();
  const repo = getRepository();
  const [rawStudents, teams] = await Promise.all([
    repo.listStudents({ onlyDirectoryApproved: true, includeAdmins: false }),
    repo.listTeams(),
  ]);

  // Privacy rule: strip email & phone before passing to client
  const students: PublicDirectoryStudent[] = rawStudents.map((s) => ({
    id: s.id,
    fullName: s.fullName,
    photoUrl: s.photoUrl,
    cohort: s.cohort,
    trackOrDomain: s.trackOrDomain,
    collegeOrOrg: s.collegeOrOrg,
    city: s.city,
    state: s.state,
    skills: s.skills,
    nonTechnicalSkills: s.nonTechnicalSkills,
    fintechInterests: s.fintechInterests,
    preferredRole: s.preferredRole,
    experienceLevel: s.experienceLevel,
    projectInterests: s.projectInterests,
    bio: s.bio,
    linkedinUrl: s.linkedinUrl,
    githubUrl: s.githubUrl,
    assignedTeamId: s.assignedTeamId,
    assignedTeamCode: s.assignedTeamCode,
    assignedTeamName: s.assignedTeamName,
    isTeamLeader: s.isTeamLeader,
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        <div className="mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Verified Cohort Network
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Student Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {students.length} verified & Admin-approved Cohort 3 members. Email addresses are kept
            private.
          </p>
        </div>
        <DirectoryClient initialStudents={students} teams={teams} />
      </main>
      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
