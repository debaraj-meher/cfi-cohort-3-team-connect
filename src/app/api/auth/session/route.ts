import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ user: null, profile: null });
  }
  const repo = getRepository();
  const profile = await repo.getStudentById(session.id);
  return NextResponse.json({ user: session, profile });
}
