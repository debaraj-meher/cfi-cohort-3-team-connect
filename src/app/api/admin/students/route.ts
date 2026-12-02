import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import { buildCsv } from "@/lib/csv";
import { getRepository } from "@/lib/data";
import type { ApprovalStatus } from "@/types/domain";

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get("status") || "all") as
    | ApprovalStatus
    | "all";
  const search = searchParams.get("search") || undefined;
  const teamId = searchParams.get("teamId") || undefined;
  const format = searchParams.get("format") || "json";

  const repo = getRepository();
  const students = await repo.listStudents({
    approvalStatus: status,
    search,
    teamId,
    includeAdmins: false,
  });

  if (format === "csv") {
    const csv = buildCsv(
      [
        "Full Name",
        "Email",
        "Phone",
        "Email Verified",
        "Approval Status",
        "Source",
        "Track",
        "College / Org",
        "City",
        "Skills",
        "Preferred Team",
        "Assigned Team",
        "Team Leader",
        "Created At",
      ],
      students.map((s) => [
        s.fullName,
        s.email,
        s.phone || "",
        s.emailVerified ? "Verified" : "Unverified",
        s.approvalStatus,
        s.source,
        s.trackOrDomain || "",
        s.collegeOrOrg || "",
        s.city || "",
        s.skills.join("; "),
        s.preferredTeamName || "",
        s.assignedTeamName || "",
        s.isTeamLeader ? "Yes" : "No",
        s.createdAt,
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="cfi-cohort3-admin-students.csv"',
      },
    });
  }

  return NextResponse.json({ students });
}
