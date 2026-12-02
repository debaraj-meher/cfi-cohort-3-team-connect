import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAuth } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";
import type { TeamLeaderStatus } from "@/types/domain";

const applySchema = z.object({
  studentId: z.string().optional(),
  preferredTeamId: z.string().nullable().optional(),
  motivation: z
    .string()
    .trim()
    .min(15, "Please write at least 15 characters describing why you want to lead."),
  experience: z.string().trim().max(1500).nullable().optional(),
  availabilityHours: z.string().trim().max(100).nullable().optional(),
});

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get("status") || "all") as
    | TeamLeaderStatus
    | "all";

  const repo = getRepository();
  const apps = await repo.listTeamLeaderApplications(status);

  if (auth.session.role === "admin") {
    return NextResponse.json({ applications: apps });
  }
  return NextResponse.json({
    applications: apps.filter((a) => a.studentId === auth.session.id),
  });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = applySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid Team Leader application payload.",
        },
        { status: 400 }
      );
    }

    const targetStudentId =
      auth.session.role === "admin" && parsed.data.studentId
        ? parsed.data.studentId
        : auth.session.id;

    const repo = getRepository();
    const application = await repo.submitTeamLeaderApplication({
      studentId: targetStudentId,
      preferredTeamId: parsed.data.preferredTeamId ?? null,
      motivation: parsed.data.motivation,
      experience: parsed.data.experience ?? null,
      availabilityHours: parsed.data.availabilityHours ?? null,
    });

    return NextResponse.json({ application }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
