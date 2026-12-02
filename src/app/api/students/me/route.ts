import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAuth } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

const updatePrefSchema = z.object({
  preferredTeamId: z.string().nullable(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const repo = getRepository();
  const student = await repo.getStudentById(auth.session.id);
  if (!student) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  const allApps = await repo.listTeamLeaderApplications("all");
  const myApplications = allApps.filter((a) => a.studentId === student.id);
  const teammates = student.assignedTeamId
    ? await repo.listStudents({
        teamId: student.assignedTeamId,
        onlyDirectoryApproved: true,
      })
    : [];

  return NextResponse.json({
    student,
    myApplications,
    teammates,
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updatePrefSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid preferredTeamId." },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const updated = await repo.updateStudentPreferredTeam(
      auth.session.id,
      parsed.data.preferredTeamId
    );
    return NextResponse.json({ student: updated });
  } catch (err) {
    return jsonError(err);
  }
}
