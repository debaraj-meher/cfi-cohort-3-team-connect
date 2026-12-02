import { NextResponse } from "next/server";
import { z } from "zod";
import { getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";
import { sendVerificationEmail } from "@/lib/email/mailer";

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required."),
    email: z.string().trim().email("Valid email address is required."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long."),
    phone: z.string().trim().optional().nullable(),
    photoUrl: z.string().trim().optional().nullable(),
    trackOrDomain: z.string().trim().optional().nullable(),
    collegeOrOrg: z.string().trim().optional().nullable(),
    city: z.string().trim().optional().nullable(),
    state: z.string().trim().optional().nullable(),
    skills: z.array(z.string().trim().min(1)).max(20).optional(),
    nonTechnicalSkills: z.array(z.string().trim().min(1)).max(20).optional(),
    fintechInterests: z.array(z.string().trim().min(1)).max(20).optional(),
    preferredRole: z.string().trim().optional().nullable(),
    experienceLevel: z.string().trim().optional().nullable(),
    projectInterests: z.string().trim().max(500).optional().nullable(),
    bio: z.string().trim().max(1500).optional().nullable(),
    linkedinUrl: z.string().trim().optional().nullable(),
    githubUrl: z.string().trim().optional().nullable(),
    preferredTeamId: z.string().trim().optional().nullable(),
    applyTeamLeader: z.boolean().optional(),
    leaderMotivation: z.string().trim().optional().nullable(),
    leaderExperience: z.string().trim().optional().nullable(),
    leaderAvailability: z.string().trim().optional().nullable(),
  })
  .refine(
    (data) =>
      !data.applyTeamLeader ||
      (data.leaderMotivation && data.leaderMotivation.trim().length >= 15),
    {
      message:
        "Please provide at least 15 characters explaining your Team Leader motivation.",
      path: ["leaderMotivation"],
    }
  );

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please check the registration fields.",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const { student, verificationToken } = await repo.registerStudent({
      ...parsed.data,
      preferredTeamId: parsed.data.preferredTeamId || null,
    });

    const emailRecord = await sendVerificationEmail(repo, {
      recipientEmail: student.email,
      recipientName: student.fullName,
      token: verificationToken,
    });

    return NextResponse.json(
      {
        student,
        emailDriver: getEmailDriver(),
        verificationUrl: emailRecord.verificationUrl,
        message:
          "Registration received! Verify your email address to move your profile into the Admin Approval Queue.",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to register student.",
      },
      { status: 400 }
    );
  }
}
