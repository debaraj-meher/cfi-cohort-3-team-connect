import { NextResponse } from "next/server";
import { buildCsv } from "@/lib/csv";
import { getRepository } from "@/lib/data";
import type { PublicDirectoryStudent } from "@/types/domain";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const teamId = searchParams.get("teamId") || undefined;
    const track = searchParams.get("track") || undefined;
    const format = searchParams.get("format") || "json";

    const repo = getRepository();
    const rawStudents = await repo.listStudents({
      onlyDirectoryApproved: true,
      includeAdmins: false,
      search,
      teamId,
      track,
    });

    // Privacy rule: Keep student email addresses & phone numbers private in public directory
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

    if (format === "csv") {
      const csv = buildCsv(
        [
          "Full Name",
          "College / Org",
          "City",
          "State",
          "Preferred Role",
          "Experience Level",
          "Technical Skills",
          "FinTech Interests",
          "Assigned Team",
          "Team Leader",
        ],
        students.map((s) => [
          s.fullName,
          s.collegeOrOrg || "",
          s.city || "",
          s.state || "",
          s.preferredRole || "",
          s.experienceLevel || "",
          s.skills.join("; "),
          s.fintechInterests.join("; "),
          s.assignedTeamName || "Unassigned",
          s.isTeamLeader ? "Yes" : "No",
        ])
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="cfi-cohort3-student-directory.csv"',
        },
      });
    }

    return NextResponse.json({ students });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load directory." },
      { status: 500 }
    );
  }
}
