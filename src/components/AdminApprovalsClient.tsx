"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  MailCheck,
  Search,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { ApprovalStatusBadge, SourceBadge } from "@/components/StatusBadge";
import { StudentAvatar } from "@/components/Avatar";
import type { ApprovalStatus, StudentView, TeamWithStats } from "@/types/domain";

const TABS: Array<{ key: ApprovalStatus | "all"; label: string }> = [
  { key: "pending_approval", label: "Awaiting Admin Approval" },
  { key: "pending_verification", label: "Pending Email Verification" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All Students" },
];

export function AdminApprovalsClient({
  initialStudents,
  teams,
}: {
  initialStudents: StudentView[];
  teams: TeamWithStats[];
}) {
  const router = useRouter();
  const [students, setStudents] = useState<StudentView[]>(initialStudents);
  const [tab, setTab] = useState<ApprovalStatus | "all">("pending_approval");
  const [search, setSearch] = useState("");
  const [teamOverrides, setTeamOverrides] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: students.length,
      pending_approval: 0,
      pending_verification: 0,
      approved: 0,
      rejected: 0,
    };
    for (const s of students) map[s.approvalStatus] = (map[s.approvalStatus] || 0) + 1;
    return map;
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (tab !== "all" && s.approvalStatus !== tab) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.trackOrDomain || "").toLowerCase().includes(q) ||
        (s.collegeOrOrg || "").toLowerCase().includes(q)
      );
    });
  }, [students, tab, search]);

  async function refreshAll() {
    const res = await fetch("/api/admin/students");
    const data = await res.json();
    if (res.ok) setStudents(data.students || []);
    router.refresh();
  }

  async function handleApprove(student: StudentView) {
    setBusyId(student.id);
    setError(null);
    setNotice(null);
    try {
      const chosenTeam =
        teamOverrides[student.id] !== undefined
          ? teamOverrides[student.id] || null
          : undefined;
      const res = await fetch(`/api/admin/students/${student.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          chosenTeam !== undefined ? { assignedTeamId: chosenTeam } : {}
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Approval failed.");
      } else {
        setNotice(
          `Approved ${data.student.fullName}${
            data.student.assignedTeamName
              ? ` and assigned to ${data.student.assignedTeamName}`
              : ""
          }.`
        );
        await refreshAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(student: StudentView) {
    const reason = window.prompt(
      `Optional rejection reason for ${student.fullName}:`,
      "Does not meet Cohort 3 eligibility"
    );
    if (reason === null) return;

    setBusyId(student.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/students/${student.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Rejection failed.");
      else {
        setNotice(`Rejected ${student.fullName}.`);
        await refreshAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleResendVerification(student: StudentView) {
    setBusyId(student.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/students/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to resend email.");
      else setNotice(`Verification email queued for ${student.email}.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkApproveReady() {
    const ready = students.filter(
      (s) => s.approvalStatus === "pending_approval" && s.emailVerified
    );
    if (ready.length === 0) return;

    setBulkBusy(true);
    setError(null);
    setNotice(null);
    let approvedCount = 0;
    try {
      for (const s of ready) {
        const res = await fetch(`/api/admin/students/${s.id}/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (res.ok) approvedCount++;
      }
      setNotice(`Bulk approved ${approvedCount} verified student(s).`);
      await refreshAll();
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === t.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label} ({counts[t.key] ?? 0})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {counts.pending_approval > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkApproveReady}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {bulkBusy
                ? "Approving..."
                : `Bulk Approve Ready (${counts.pending_approval})`}
            </button>
          )}
          <a
            href={`/api/admin/students?format=csv&status=${tab}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student name, email, track, college..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
        />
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

      {/* Mobile Card List */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No students in this filter.
          </div>
        ) : (
          filtered.map((s) => {
            const selectedTeamValue =
              teamOverrides[s.id] !== undefined
                ? teamOverrides[s.id]
                : s.assignedTeamId || s.preferredTeamId || "";
            return (
              <div
                key={s.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <StudentAvatar
                      name={s.fullName}
                      photoUrl={s.photoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-bold text-slate-900">
                        {s.fullName}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {s.email}
                      </div>
                    </div>
                  </div>
                  <SourceBadge source={s.source} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <ApprovalStatusBadge status={s.approvalStatus} />
                  <span className="text-slate-500">
                    Prefers: <strong>{s.preferredTeamName || "None"}</strong>
                  </span>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Assign Team (Max 10)
                  </label>
                  <select
                    value={selectedTeamValue}
                    onChange={(e) =>
                      setTeamOverrides((prev) => ({
                        ...prev,
                        [s.id]: e.target.value,
                      }))
                    }
                    disabled={s.approvalStatus === "rejected"}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {teams.map((t) => (
                      <option
                        key={t.id}
                        value={t.id}
                        disabled={
                          t.memberCount >= t.maxCapacity &&
                          s.assignedTeamId !== t.id
                        }
                      >
                        {t.name} ({t.memberCount}/{t.maxCapacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {!s.emailVerified && s.approvalStatus !== "rejected" && (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => handleResendVerification(s)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800"
                    >
                      <MailCheck className="h-3.5 w-3.5" /> Resend Email
                    </button>
                  )}
                  {s.approvalStatus !== "approved" && (
                    <button
                      type="button"
                      disabled={busyId === s.id || !s.emailVerified}
                      onClick={() => handleApprove(s)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                  )}
                  {s.approvalStatus !== "rejected" && (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => handleReject(s)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Student & Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Preferred Team</th>
                <th className="px-4 py-3">Assign Team (Max 10)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    No students in this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const selectedTeamValue =
                    teamOverrides[s.id] !== undefined
                      ? teamOverrides[s.id]
                      : s.assignedTeamId || s.preferredTeamId || "";

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <StudentAvatar
                            name={s.fullName}
                            photoUrl={s.photoUrl}
                            size="sm"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              {s.fullName}
                            </div>
                            <div className="text-xs text-slate-500">{s.email}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <SourceBadge source={s.source} />
                              {s.trackOrDomain && (
                                <span className="text-[11px] text-slate-500">
                                  {s.trackOrDomain}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <ApprovalStatusBadge status={s.approvalStatus} />
                        <div className="mt-1 text-[11px] text-slate-500">
                          Email: {s.emailVerified ? "Verified" : "Unverified"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {s.preferredTeamName || (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={selectedTeamValue}
                          onChange={(e) =>
                            setTeamOverrides((prev) => ({
                              ...prev,
                              [s.id]: e.target.value,
                            }))
                          }
                          disabled={s.approvalStatus === "rejected"}
                          className="w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {teams.map((t) => (
                            <option
                              key={t.id}
                              value={t.id}
                              disabled={
                                t.memberCount >= t.maxCapacity &&
                                s.assignedTeamId !== t.id
                              }
                            >
                              {t.name} ({t.memberCount}/{t.maxCapacity})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {!s.emailVerified && s.approvalStatus !== "rejected" && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => handleResendVerification(s)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <MailCheck className="h-3.5 w-3.5" /> Resend Email
                            </button>
                          )}
                          {s.approvalStatus !== "approved" && (
                            <button
                              type="button"
                              disabled={busyId === s.id || !s.emailVerified}
                              title={
                                !s.emailVerified
                                  ? "Email verification required before approval"
                                  : "Approve student"
                              }
                              onClick={() => handleApprove(s)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                            </button>
                          )}
                          {s.approvalStatus !== "rejected" && (
                            <button
                              type="button"
                              disabled={busyId === s.id}
                              onClick={() => handleReject(s)}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
