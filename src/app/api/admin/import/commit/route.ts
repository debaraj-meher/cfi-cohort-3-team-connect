import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";
import { sendVerificationEmail } from "@/lib/email/mailer";

const commitRowSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  phone: z.string().trim().nullable().optional(),
  trackOrDomain: z.string().trim().nullable().optional(),
  collegeOrOrg: z.string().trim().nullable().optional(),
  city: z.string().trim().nullable().optional(),
  skills: z.array(z.string().trim()).optional(),
  bio: z.string().trim().nullable().optional(),
  linkedinUrl: z.string().trim().nullable().optional(),
  githubUrl: z.string().trim().nullable().optional(),
  preferredTeamId: z.string().nullable().optional(),
  applyTeamLeader: z.boolean().optional(),
  leaderMotivation: z.string().trim().nullable().optional(),
});

const commitSchema = z.object({
  fileName: z.string().trim().min(1),
  storagePath: z.string().nullable().optional(),
  pdfType: z.enum(["structured_roster", "narrative_intro", "mixed"]),
  importMode: z.enum(["pdf", "text"]).optional().default("pdf"),
  totalExtracted: z.number().int().min(0),
  sendVerificationEmails: z.boolean().optional().default(true),
  rows: z.array(commitRowSchema).min(1, "Select at least one valid row to import."),
});

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const body = await req.json();
    const parsed = commitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid bulk import commit payload.",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const result = await repo.commitBulkImport({
      fileName: parsed.data.fileName,
      storagePath: parsed.data.storagePath ?? null,
      pdfType: parsed.data.pdfType,
      importMode: parsed.data.importMode,
      totalExtracted: parsed.data.totalExtracted,
      uploadedBy: admin.session.email,
      rows: parsed.data.rows,
    });

    if (parsed.data.sendVerificationEmails) {
      const sourceLabel =
        parsed.data.pdfType === "narrative_intro"
          ? "Bulk Narrative PDF Import"
          : "Bulk Structured Roster PDF Import";

      for (const item of result.imported) {
        await sendVerificationEmail(repo, {
          recipientEmail: item.student.email,
          recipientName: item.student.fullName,
          token: item.verificationToken,
          sourceLabel,
        });
      }
    }

    return NextResponse.json(
      {
        batch: result.batch,
        importedCount: result.imported.length,
        skippedDuplicates: result.skippedDuplicates,
        message: `Imported ${result.imported.length} student(s) as Pending Verification & Approval.`,
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
