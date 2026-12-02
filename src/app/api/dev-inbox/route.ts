import { NextResponse } from "next/server";
import { getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email") || undefined;
    const repo = getRepository();
    const messages = await repo.listDevEmails(email);

    return NextResponse.json({
      emailDriver: getEmailDriver(),
      messages,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load development inbox.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      status?: "opened" | "verified";
    };
    if (!body.id || !body.status) {
      return NextResponse.json(
        { error: "Message id and status are required." },
        { status: 400 }
      );
    }
    const repo = getRepository();
    await repo.markDevEmailStatus(body.id, body.status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to update message status." },
      { status: 500 }
    );
  }
}
