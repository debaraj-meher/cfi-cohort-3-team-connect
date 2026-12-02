import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  assignedTeamId: z.string().nullable().optional(),
  adminNotes: z.string().trim().max(500).nullable().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid Team Leader review decision." },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const application = await repo.reviewTeamLeaderApplication({
      applicationId: id,
      decision: parsed.data.decision,
      adminEmail: admin.session.email,
      assignedTeamId: parsed.data.assignedTeamId ?? null,
      adminNotes: parsed.data.adminNotes ?? null,
    });

    return NextResponse.json({ application });
  } catch (err) {
    return jsonError(err);
  }
}
