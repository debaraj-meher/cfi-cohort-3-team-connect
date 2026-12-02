import { NextResponse } from "next/server";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { reason?: string };

    const repo = getRepository();
    const student = await repo.rejectStudent(
      id,
      admin.session.email,
      body.reason
    );
    return NextResponse.json({ student });
  } catch (err) {
    return jsonError(err);
  }
}
