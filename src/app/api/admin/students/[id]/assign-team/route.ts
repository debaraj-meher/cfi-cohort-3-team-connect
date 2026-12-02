import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

const assignSchema = z.object({
  teamId: z.string().nullable(),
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
    const parsed = assignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid teamId." }, { status: 400 });
    }

    const repo = getRepository();
    const student = await repo.assignStudentToTeam(id, parsed.data.teamId);
    return NextResponse.json({ student });
  } catch (err) {
    return jsonError(err);
  }
}
