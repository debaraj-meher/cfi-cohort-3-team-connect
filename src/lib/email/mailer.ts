import nodemailer from "nodemailer";
import { getAppUrl, getEmailDriver } from "@/lib/config";
import type { CohortRepository } from "@/lib/data/repository";
import type { DevEmailMessage } from "@/types/domain";

export interface VerificationEmailPayload {
  recipientEmail: string;
  recipientName: string;
  token: string;
  sourceLabel?: string;
}

export async function sendVerificationEmail(
  repo: CohortRepository,
  payload: VerificationEmailPayload
): Promise<DevEmailMessage> {
  const appUrl = getAppUrl();
  const verificationUrl = `${appUrl}/verify?token=${encodeURIComponent(
    payload.token
  )}`;
  const driver = getEmailDriver();
  const subject = "Verify your email — CFI Cohort 3 Team Connect Portal";

  const introNote = payload.sourceLabel
    ? `Your student profile was added via ${payload.sourceLabel}.`
    : "Thank you for registering for CFI Cohort 3 Team Connect.";

  const bodyText = [
    `Hello ${payload.recipientName},`,
    "",
    introNote,
    "Please verify your email address using the link below. Once your email is verified, your profile will enter the Admin Approval Queue before appearing in the Student Directory.",
    "",
    `Verification Link: ${verificationUrl}`,
    "",
    "This link expires in 48 hours.",
    "",
    "— CFI Cohort 3 Operations Team",
  ].join("\n");

  const bodyHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; color: #0f172a;">
      <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #1d4ed8; margin-bottom: 8px;">
        CFI Cohort 3 • Team Connect Portal
      </div>
      <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">Verify your email address</h2>
      <p style="margin: 0 0 12px; line-height: 1.55; color: #334155;">Hello <strong>${escapeHtml(
        payload.recipientName
      )}</strong>,</p>
      <p style="margin: 0 0 16px; line-height: 1.55; color: #334155;">${escapeHtml(
        introNote
      )} Please confirm your email address to move your application to the <strong>Admin Approval Queue</strong>.</p>
      <div style="margin: 24px 0;">
        <a href="${verificationUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 8px;">
          Verify Email Address
        </a>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #64748b;">Or copy and paste this URL into your browser:</p>
      <p style="margin: 0; font-size: 12px; word-break: break-all; color: #1d4ed8;">${verificationUrl}</p>
    </div>
  `.trim();

  if (driver === "smtp") {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from:
        process.env.SMTP_FROM ||
        "CFI Cohort 3 Team Connect <no-reply@cfi-cohort3.org>",
      to: payload.recipientEmail,
      subject,
      text: bodyText,
      html: bodyHtml,
    });
  }

  // Always record in dev_email_inbox when in dev_inbox mode (and audit trail in smtp mode)
  return repo.logDevEmail({
    recipientEmail: payload.recipientEmail,
    recipientName: payload.recipientName,
    subject,
    bodyText,
    bodyHtml,
    verificationUrl,
    token: payload.token,
    deliveryMode: driver,
    status: "sent",
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
