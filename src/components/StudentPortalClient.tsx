"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2, MailCheck, UsersRound } from "lucide-react";
import { ApprovalStatusBadge, LeaderStatusBadge } from "@/components/StatusBadge";
import type {
  StudentView,
  TeamLeaderApplicationView,
  TeamWithStats,
} from "@/types/domain";

export function StudentPortalClient({
  initialStudent,
  initialApplications,
  teammates,
  teams,
}: {
  initialStudent: StudentView;
  initialApplications: TeamLeaderApplicationView[];
  teammates: StudentView[];
  teams: TeamWithStats[];
}) {
  const router = useRouter();
  const [student, setStudent] = useState(initialStudent);
  const [applications, setApplications] = useState(initialApplications);
  const [preferredTeamId, setPreferredTeamId] = useState(
    initialStudent.preferredTeamId || ""
  );

  const [motivation, setMotivation] = useState("");
  const [experience, setExperience] = useState("");
  const [availability, setAvailability] = useState("8–10 hrs/week");

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState(false);
  const [submittingTL, setSubmittingTL] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleResendVerification() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/students/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to resend.");
      else setNotice("Verification email sent! Check the Dev Email Inbox.");
    } finally {
      setResending(false);
    }
  }

  async function handleUpdatePreference(e: React.FormEvent) {
    e.preventDefault();
    setSavingPref(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/students/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredTeamId: preferredTeamId || null }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to update preference.");
      else {
        setStudent(data.student);
        setNotice("Preferred team updated.");
        router.refresh();
      }
    } finally {
      setSavingPref(false);
    }
  }

  async function handleSubmitTL(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingTL(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/team-leader-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredTeamId: preferredTeamId || student.preferredTeamId || null,
          motivation,
          experience,
          availabilityHours: availability,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit Team Leader application.");
      } else {
        setApplications((prev) => {
          const rest = prev.filter((a) => a.id !== data.application.id);
          return [data.application, ...rest];
        });
        setMotivation("");
        setNotice("Team Leader application submitted for Admin review.");
        router.refresh();
      }
    } finally {
      setSubmittingTL(false);
    }
  }

  const latestApp = applications[0] || null;

  return (
    <div className="space-y-6">
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Status Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{student.fullName}</h1>
            <p className="text-sm text-slate-600">
              {student.email} • {student.trackOrDomain || "General Track"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ApprovalStatusBadge status={student.approvalStatus} />
            {student.isTeamLeader && (
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                <Award className="h-3.5 w-3.5" /> Team Leader
              </span>
            )}
          </div>
        </div>

        {!student.emailVerified && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div>
              <strong>Action Required:</strong> Your email is not verified yet. Verify it before
              Admin approval can proceed.
            </div>
            <div className="flex gap-2">
              <Link
                href={`/dev-inbox?email=${encodeURIComponent(student.email)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <MailCheck className="h-3.5 w-3.5" /> Open Dev Inbox
              </Link>
              <button
                type="button"
                disabled={resending}
                onClick={handleResendVerification}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                {resending ? "Sending..." : "Resend Verification"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Email Status</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {student.emailVerified ? "Verified" : "Not Verified"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">
              Preferred Team (Single Choice)
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {student.preferredTeamName || "None selected"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Assigned Team</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {student.assignedTeamName || "Pending Assignment"}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Single Preferred Team Selector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Preferred Team Selection
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Each student can select only one preferred team among the 40 Cohort 3 teams.
          </p>
          <form onSubmit={handleUpdatePreference} className="mt-4 space-y-3">
            <select
              value={preferredTeamId}
              onChange={(e) => setPreferredTeamId(e.target.value)}
              disabled={Boolean(student.assignedTeamId)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">No preference</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code}) — {t.memberCount}/{t.maxCapacity} members
                </option>
              ))}
            </select>
            {student.assignedTeamId ? (
              <p className="text-xs text-slate-500">
                You are already assigned to <strong>{student.assignedTeamName}</strong>. Contact an
                Admin to request a team transfer.
              </p>
            ) : (
              <button
                type="submit"
                disabled={savingPref}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingPref ? "Saving..." : "Save Preferred Team"}
              </button>
            )}
          </form>
        </div>

        {/* Team Leader Application */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Team Leader Application
            </h2>
            {latestApp && <LeaderStatusBadge status={latestApp.status} />}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Any Cohort 3 student may apply to become a Team Leader.
          </p>

          {latestApp && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <div className="font-semibold text-slate-900">
                Latest Application ({latestApp.preferredTeamName || "Any Team"})
              </div>
              <p className="mt-1">{latestApp.motivation}</p>
              {latestApp.adminNotes && (
                <p className="mt-1.5 text-slate-500">
                  Admin Note: {latestApp.adminNotes}
                </p>
              )}
            </div>
          )}

          {!student.isTeamLeader && (
            <form onSubmit={handleSubmitTL} className="mt-4 space-y-3">
              <textarea
                rows={3}
                required
                minLength={15}
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="Explain your motivation and coordination approach for leading an 8–10 member team..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="Prior leadership experience"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                  placeholder="Availability (e.g., 10 hrs/wk)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submittingTL}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Award className="h-3.5 w-3.5" />
                {submittingTL
                  ? "Submitting..."
                  : latestApp?.status === "pending"
                  ? "Update Pending Application"
                  : "Apply to Become Team Leader"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Teammates */}
      {student.assignedTeamId && student.approvalStatus === "approved" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2">
            <UsersRound className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Your Team Roster — {student.assignedTeamName} ({teammates.length} members)
            </h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {teammates.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900">{m.fullName}</div>
                  {m.isTeamLeader && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                      Leader
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-600">{m.email}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {m.trackOrDomain || "General"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
