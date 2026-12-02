"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Search, AlertCircle } from "lucide-react";
import { StudentAvatar, TeamAvatar } from "@/components/Avatar";
import { CapacityBadge } from "@/components/StatusBadge";
import type { SessionUser, TeamWithStats } from "@/types/domain";

export function TeamsDiscoveryClient({
  teams,
  session,
  currentPreferredTeamId,
  currentAssignedTeamId,
}: {
  teams: TeamWithStats[];
  session: SessionUser | null;
  currentPreferredTeamId: string | null;
  currentAssignedTeamId: string | null;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [preferredId, setPreferredId] = useState<string | null>(
    currentPreferredTeamId
  );
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.track.toLowerCase().includes(q) ||
        (t.projectInterest || "").toLowerCase().includes(q) ||
        (t.leaderName || "").toLowerCase().includes(q) ||
        t.requiredSkills.some((s) => s.toLowerCase().includes(q))
    );
  }, [teams, search]);

  async function handleApplyToJoin(team: TeamWithStats) {
    setError(null);
    setNotice(null);

    if (!session || session.role !== "student") {
      router.push(`/register?team=${encodeURIComponent(team.id)}`);
      return;
    }

    if (currentAssignedTeamId) {
      setError("You are already assigned to a team. Contact Admin for transfers.");
      return;
    }

    setBusyTeamId(team.id);
    try {
      const res = await fetch("/api/students/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredTeamId: team.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update preferred team.");
      } else {
        setPreferredId(team.id);
        setNotice(
          `Selected ${team.name} as your single preferred team. Admin will confirm your placement.`
        );
        router.refresh();
      }
    } finally {
      setBusyTeamId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search teams by name, track, skill, or leader..."
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((t) => {
          const pct = Math.min(
            100,
            Math.round((t.memberCount / t.maxCapacity) * 100)
          );
          const isPreferred = preferredId === t.id;
          const isFull = t.memberCount >= t.maxCapacity;

          return (
            <article
              key={t.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition ${
                isPreferred
                  ? "border-indigo-500 ring-1 ring-indigo-500/20"
                  : "border-slate-200 hover:border-indigo-200"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <TeamAvatar teamNumber={t.teamNumber} name={t.name} size="sm" />
                  <CapacityBadge
                    status={t.capacityStatus}
                    count={t.memberCount}
                    min={t.minCapacity}
                    max={t.maxCapacity}
                  />
                </div>

                <h2 className="mt-3 text-base font-bold text-slate-900">
                  {t.name}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-indigo-600">
                  {t.projectInterest || t.track}
                </p>

                {/* Team Leader */}
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5">
                  <StudentAvatar
                    name={t.leaderName || "Open Leader"}
                    photoUrl={t.leaderPhotoUrl}
                    size="xs"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Team Leader
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-800">
                      {t.leaderName || "Open for Applications"}
                    </div>
                  </div>
                </div>

                {t.requiredSkills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {t.requiredSkills.slice(0, 3).map((sk) => (
                      <span
                        key={sk}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                    <span>
                      {t.memberCount} / {t.maxCapacity} members
                    </span>
                    <span className="font-semibold text-teal-700">
                      {t.availableSeats} seats left
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyTeamId === t.id || isFull || isPreferred}
                  onClick={() => handleApplyToJoin(t)}
                  className={`min-h-[42px] w-full rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    isPreferred
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : isFull
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-indigo-600 text-white hover:bg-indigo-700"
                  }`}
                >
                  {isPreferred
                    ? "Selected Preferred Team"
                    : isFull
                    ? "Team Full (10/10)"
                    : busyTeamId === t.id
                    ? "Saving..."
                    : "Apply to Join"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
