import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import type { SessionUser } from "@/types/domain";

export async function requireAuth(): Promise<
  { session: SessionUser; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }
  return { session };
}

export async function requireAdmin(): Promise<
  { session: SessionUser; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Admin authentication required." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Admin privileges required." },
        { status: 403 }
      ),
    };
  }
  return { session };
}

export function jsonError(err: unknown, status = 400): NextResponse {
  const message =
    err instanceof Error ? err.message : "An unexpected error occurred.";
  return NextResponse.json({ error: message }, { status });
}
