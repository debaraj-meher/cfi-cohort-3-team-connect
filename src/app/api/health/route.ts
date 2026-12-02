import { NextResponse } from "next/server";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export async function GET() {
  try {
    const repo = getRepository();
    const stats = await repo.getDashboardStats();
    return NextResponse.json({
      ok: true,
      dataDriver: getDataDriver(),
      emailDriver: getEmailDriver(),
      stats,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}
