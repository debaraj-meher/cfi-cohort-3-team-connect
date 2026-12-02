import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

const settingsSchema = z.object({
  targetTeamsCount: z.number().int().min(1).max(100).optional(),
  minTeamSize: z.number().int().min(1).max(50).optional(),
  maxTeamSize: z.number().int().min(1).max(50).optional(),
});

export async function GET() {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;
  const repo = getRepository();
  const settings = await repo.getCohortSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: Request) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings." },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const settings = await repo.updateCohortSettings(parsed.data);
    return NextResponse.json({ settings });
  } catch (err) {
    return jsonError(err);
  }
}
