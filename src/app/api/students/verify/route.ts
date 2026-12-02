import { NextResponse } from "next/server";
import { getRepository } from "@/lib/data";

async function handleVerify(token: string | null | undefined) {
  if (!token || !token.trim()) {
    return NextResponse.json(
      { error: "Verification token is missing." },
      { status: 400 }
    );
  }

  try {
    const repo = getRepository();
    const result = await repo.verifyEmailToken(token);
    return NextResponse.json({
      ok: true,
      alreadyVerified: result.alreadyVerified,
      student: result.student,
      message: result.alreadyVerified
        ? "This email address is already verified."
        : "Email verified! Your profile is now pending Admin approval.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Email verification failed.",
      },
      { status: 400 }
    );
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  return handleVerify(searchParams.get("token"));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  return handleVerify(body.token);
}
