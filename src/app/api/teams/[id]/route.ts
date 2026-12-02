import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  projectInterest: z.string().trim().max(240).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).max(15).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  leaderStudentId: z.string().nullable().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const repo = getRepository();
  const details = await repo.getTeamDetails(id);
  if (!details) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const session = await getCurrentSession();
  const isAdmin = session?.role === "admin";

  return NextResponse.json({
    team: details.team,
    members: isAdmin
      ? details.members
      : details.members.filter(
          (m) => m.approvalStatus === "approved" && m.emailVerified
        ),
    preferredApplicants: isAdmin ? details.preferredApplicants : [],
    leaderApplications: isAdmin ? details.leaderApplications : [],
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateTeamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid team update." },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const updated = await repo.updateTeam(id, parsed.data);
    return NextResponse.json({ team: updated });
  } catch (err) {
    return jsonError(err);
  }
}
