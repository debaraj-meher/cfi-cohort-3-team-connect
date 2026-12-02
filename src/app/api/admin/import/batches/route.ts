import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";

export async function GET() {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const repo = getRepository();
  const batches = await repo.listImportBatches();
  return NextResponse.json({ batches });
}
