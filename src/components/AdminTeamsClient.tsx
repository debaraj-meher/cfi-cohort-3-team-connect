"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Download,
  UserMinus,
  UserPlus,
  Save,
} from "lucide-react";
import { CapacityBadge } from "@/components/StatusBadge";
import { buildCsv } from "@/lib/csv";
import type { StudentView, TeamWithStats } from "@/types/domain";

export function AdminTeamsClient({
  initialTeams,
  initialStudents,
  initialTargetTeamsCount = 40,
}: {
  initialTeams: TeamWithStats[];
  initialStudents: StudentView[];
  initialTargetTeamsCount?: number;
}) {
  const router = useRouter();
  const [teams, setTeams] = useState<TeamWithStats[]>(initialTeams);
  const [targetCount, setTargetCount] = useState(initialTargetTeamsCount);
  const [savingTarget, setSavingTarget] = useState(false);
  const [students, setStudents] = useState<StudentView[]>(initialStudents);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    initialTeams[0]?.id || ""
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) || teams[0] || null,
    [teams, selectedTeamId]
  );

  const [editName, setEditName] = useState(selectedTeam?.name || "");
  const [editTrack, setEditTrack] = useState(selectedTeam?.track || "General");
  const [editDesc, setEditDesc] = useState(selectedTeam?.description || "");
  const [editLeaderId, setEditLeaderId] = useState(
    selectedTeam?.leaderStudentId || ""
  );
  const [addStudentId, setAddStudentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function selectTeam(t: TeamWithStats) {
    setSelectedTeamId(t.id);
    setEditName(t.name);
    setEditTrack(t.track);
    setEditDesc(t.description || "");
    setEditLeaderId(t.leaderStudentId || "");
    setAddStudentId("");
    setNotice(null);
    setError(null);
  }

  const filteredTeams = useMemo(() => {
    if (statusFilter === "all") return teams;
    return teams.filter((t) => t.capacityStatus === statusFilter);
  }, [teams, statusFilter]);

  const teamMembers = useMemo(
    () =>
      students.filter(
        (s) =>
          s.assignedTeamId === selectedTeam?.id &&
          s.approvalStatus !== "rejected"
      ),
    [students, selectedTeam]
  );

  const assignableApprovedStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.approvalStatus === "approved" &&
          s.emailVerified &&
          s.assignedTeamId !== selectedTeam?.id
      ),
    [students, selectedTeam]
  );

  async function refreshAll() {
    const [tRes, sRes] = await Promise.all([
      fetch("/api/teams"),
      fetch("/api/admin/students"),
    ]);
    const tData = await tRes.json();
    const sData = await sRes.json();
    if (tRes.ok) setTeams(tData.teams || []);
    if (sRes.ok) setStudents(sData.students || []);
    router.refresh();
  }

  async function handleSaveTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTeam) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/teams/${selectedTeam.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          track: editTrack,
          description: editDesc || null,
          leaderStudentId: editLeaderId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to update team.");
      else {
        setNotice(`Saved settings for ${data.team.name}.`);
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignStudent(studentId: string, targetTeamId: string | null) {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/students/${studentId}/assign-team`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: targetTeamId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Assignment failed.");
      } else {
        setNotice(
          targetTeamId
            ? `Assigned ${data.student.fullName} to ${selectedTeam?.name}.`
            : `Removed ${data.student.fullName} from team.`
        );
        setAddStudentId("");
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTargetCount(e: React.FormEvent) {
    e.preventDefault();
    setSavingTarget(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetTeamsCount: targetCount }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Could not update target teams.");
      else {
        setNotice(`Target teams updated to ${data.settings.targetTeamsCount}.`);
        await refreshAll();
      }
    } finally {
      setSavingTarget(false);
    }
  }

  function handleExportTeamCsv() {
    if (!selectedTeam) return;
    const csv = buildCsv(
      [
        "Team Code",
        "Team Name",
        "Student Name",
        "Email",
        "Phone",
        "Track",
        "Skills",
        "Role",
      ],
      teamMembers.map((m) => [
        selectedTeam.code,
        selectedTeam.name,
        m.fullName,
        m.email,
        m.phone || "",
        m.trackOrDomain || "",
        m.skills.join("; "),
        selectedTeam.leaderStudentId === m.id ? "Team Leader" : "Member",
      ])
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedTeam.code.toLowerCase()}-roster.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Pane: 40 Teams Selector */}
      <div className="space-y-3 lg:col-span-4">
        <form
          onSubmit={handleSaveTargetCount}
          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
        >
          <label className="text-xs font-semibold text-slate-700">
            Target Teams:
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={100}
              value={targetCount}
              onChange={(e) => setTargetCount(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
            />
            <button
              type="submit"
              disabled={savingTarget}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingTarget ? "..." : "Apply"}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="all">All 40 Teams ({teams.length})</option>
            <option value="empty">
              Empty ({teams.filter((t) => t.capacityStatus === "empty").length})
            </option>
            <option value="underfilled">
              Underfilled 1–7 (
              {teams.filter((t) => t.capacityStatus === "underfilled").length})
            </option>
            <option value="target_met">
              Target Met 8–9 (
              {teams.filter((t) => t.capacityStatus === "target_met").length})
            </option>
            <option value="full">
              Full 10/10 ({teams.filter((t) => t.capacityStatus === "full").length})
            </option>
          </select>
        </div>

        <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {filteredTeams.map((t) => {
            const active = selectedTeam?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTeam(t)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  active
                    ? "border-blue-600 bg-blue-50/70 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {t.name}
                  </span>
                  <CapacityBadge
                    status={t.capacityStatus}
                    count={t.memberCount}
                    min={t.minCapacity}
                    max={t.maxCapacity}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {t.code} • {t.track}
                  </span>
                  <span>{t.leaderName ? `TL: ${t.leaderName}` : "No TL"}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Pane: Selected Team Editor & Roster */}
      <div className="space-y-5 lg:col-span-8">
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

        {selectedTeam && (
          <>
            <form
              onSubmit={handleSaveTeam}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono-code text-xs font-bold text-slate-400">
                    {selectedTeam.code}
                  </span>
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedTeam.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportTeamCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Team CSV
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" /> Save Team
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Team Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Track / Focus
                  </label>
                  <input
                    type="text"
                    value={editTrack}
                    onChange={(e) => setEditTrack(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Team Leader (Approved)
                  </label>
                  <select
                    value={editLeaderId}
                    onChange={(e) => setEditLeaderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">No Team Leader</option>
                    {teamMembers
                      .filter((m) => m.approvalStatus === "approved")
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Team Description
                </label>
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </form>

            {/* Assign Approved Student */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Team Roster ({teamMembers.length}/{selectedTeam.maxCapacity} •
                    Target 8–10)
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedTeam.preferredRequestCount} student(s) selected this as
                    their single preferred team.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={addStudentId}
                    onChange={(e) => setAddStudentId(e.target.value)}
                    disabled={teamMembers.length >= selectedTeam.maxCapacity}
                    className="w-56 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                  >
                    <option value="">
                      {teamMembers.length >= selectedTeam.maxCapacity
                        ? "Team at max capacity (10)"
                        : "Add approved student..."}
                    </option>
                    {assignableApprovedStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.assignedTeamName || "Unassigned"})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !addStudentId ||
                      teamMembers.length >= selectedTeam.maxCapacity
                    }
                    onClick={() =>
                      handleAssignStudent(addStudentId, selectedTeam.id)
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Assign
                  </button>
                </div>
              </div>

              {teamMembers.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                  No students assigned to {selectedTeam.name} yet.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {teamMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {m.fullName}
                          </span>
                          {selectedTeam.leaderStudentId === m.id && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                              <Award className="h-3 w-3" /> Team Leader
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.email} • {m.trackOrDomain || "General"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAssignStudent(m.id, null)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <UserMinus className="h-3.5 w-3.5" /> Unassign
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
