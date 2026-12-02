import Link from "next/link";
import { CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { ApprovalStatusBadge } from "@/components/StatusBadge";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const session = await getCurrentSession();

  let status: "success" | "error" | "missing" = "missing";
  let message = "No verification token was provided in the URL.";
  let alreadyVerified = false;
  let studentEmail = "";
  let approvalStatus: "pending_verification" | "pending_approval" | "approved" | "rejected" =
    "pending_approval";

  if (token?.trim()) {
    try {
      const repo = getRepository();
      const res = await repo.verifyEmailToken(token);
      status = "success";
      alreadyVerified = res.alreadyVerified;
      studentEmail = res.student.email;
      approvalStatus = res.student.approvalStatus;
      message = res.alreadyVerified
        ? "This email address has already been verified."
        : "Your email address has been verified! Your profile is now in the Admin Approval Queue.";
    } catch (err) {
      status = "error";
      message =
        err instanceof Error ? err.message : "Email verification failed.";
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {status === "success" ? (
            <div className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                {alreadyVerified ? "Email Already Verified" : "Email Verified Successfully"}
              </h1>
              <p className="text-sm text-slate-600">{message}</p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Account</span>
                  <span className="font-medium text-slate-900">{studentEmail}</span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-slate-500">Current Stage</span>
                  <ApprovalStatusBadge status={approvalStatus} />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Student Sign In <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/dev-inbox"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Dev Inbox
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">Verification Issue</h1>
              <p className="text-sm text-slate-600">{message}</p>
              <Link
                href="/dev-inbox"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Open Dev Verification Inbox
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
