"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Award, CheckCircle2, XCircle } from "lucide-react";
import { ApprovalStatusBadge, LeaderStatusBadge } from "@/components/StatusBadge";
import type {
  TeamLeaderApplicationView,
  TeamLeaderStatus,
  TeamWithStats,
} from "@/types/domain";

export function AdminLeadersClient({
  initialApplications,
  teams,
}: {
  initialApplications: TeamLeaderApplicationView[];
  teams: TeamWithStats[];
}) {
  const router = useRouter();
  const [applications, setApplications] = useState(initialApplications);
  const [filterStatus, setFilterStatus] = useState<TeamLeaderStatus | "all">(
    "pending"
  );
  const [teamChoice, setTeamChoice] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = applications.filter((a) =>
    filterStatus === "all" ? true : a.status === filterStatus
  );

  async function refresh() {
    const res = await fetch("/api/team-leader-applications");
    const data = await res.json();
    if (res.ok) setApplications(data.applications || []);
    router.refresh();
  }

  async function handleReview(
    app: TeamLeaderApplicationView,
    decision: "approved" | "rejected"
  ) {
    setBusyId(app.id);
    setError(null);
    setNotice(null);
    try {
      const targetTeamId =
        teamChoice[app.id] !== undefined
          ? teamChoice[app.id] || null
          : app.preferredTeamId;

      const res = await fetch(
        `/api/admin/team-leader-applications/${app.id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            assignedTeamId: decision === "approved" ? targetTeamId : null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Review action failed.");
      } else {
        setNotice(
          decision === "approved"
            ? `Appointed ${app.studentName} as Team Leader for ${
                data.application.assignedTeamName || "selected team"
              }.`
            : `Declined Team Leader application for ${app.studentName}.`
        );
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(["pending", "approved", "rejected", "all"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
              filterStatus === st
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {st} (
            {st === "all"
              ? applications.length
              : applications.filter((a) => a.status === st).length}
            )
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Award className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            No Team Leader applications in this status.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((app) => {
            const selectedTeam =
              teamChoice[app.id] !== undefined
                ? teamChoice[app.id]
                : app.assignedTeamId || app.preferredTeamId || "";

            return (
              <div
                key={app.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {app.studentName}
                      </h3>
                      <LeaderStatusBadge status={app.status} />
                      <ApprovalStatusBadge status={app.studentApprovalStatus} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {app.studentEmail} • Track: {app.studentTrack || "General"} •
                      Preferred Team: {app.preferredTeamName || "None"}
                    </p>
                  </div>

                  {app.status === "pending" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedTeam}
                        onChange={(e) =>
                          setTeamChoice((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Select Team (01–40)</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.memberCount}/{t.maxCapacity})
                            {t.leaderName ? ` • Current TL: ${t.leaderName}` : ""}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={
                          busyId === app.id ||
                          app.studentApprovalStatus !== "approved"
                        }
                        title={
                          app.studentApprovalStatus !== "approved"
                            ? "Approve student profile first before appointing as Team Leader"
                            : "Approve & appoint Team Leader"
                        }
                        onClick={() => handleReview(app, "approved")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Appoint Leader
                      </button>
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => handleReview(app, "rejected")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Motivation & Leadership Plan
                    </div>
                    <p className="mt-1 text-sm leading-relaxed">{app.motivation}</p>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-500">
                        Experience:
                      </span>{" "}
                      {app.experience || "Not specified"}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">
                        Availability:
                      </span>{" "}
                      {app.availabilityHours || "Not specified"}
                    </div>
                    {app.assignedTeamName && (
                      <div>
                        <span className="font-semibold text-slate-500">
                          Appointed Team:
                        </span>{" "}
                        <strong className="text-indigo-700">
                          {app.assignedTeamName}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
