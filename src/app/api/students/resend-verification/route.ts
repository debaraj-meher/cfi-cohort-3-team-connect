import { NextResponse } from "next/server";
import { getRepository } from "@/lib/data";
import { sendVerificationEmail } from "@/lib/email/mailer";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { studentId?: string; email?: string };
    const repo = getRepository();

    let student = body.studentId
      ? await repo.getStudentById(body.studentId)
      : body.email
      ? await repo.getStudentByEmail(body.email)
      : null;

    if (!student || student.role !== "student") {
      return NextResponse.json(
        { error: "Student account not found." },
        { status: 404 }
      );
    }

    if (student.emailVerified) {
      return NextResponse.json(
        { error: "Student email is already verified." },
        { status: 400 }
      );
    }

    const fresh = await repo.createVerificationTokenForStudent(student.id);
    student = fresh.student;
    const emailRecord = await sendVerificationEmail(repo, {
      recipientEmail: student.email,
      recipientName: student.fullName,
      token: fresh.verificationToken,
    });

    return NextResponse.json({
      ok: true,
      verificationUrl: emailRecord.verificationUrl,
      message: `Verification email sent to ${student.email}.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not resend verification email.",
      },
      { status: 400 }
    );
  }
}
