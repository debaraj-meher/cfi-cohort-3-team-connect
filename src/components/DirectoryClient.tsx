"use client";

import { useMemo, useState } from "react";
import {
  Award,
  Download,
  ExternalLink,
  MapPin,
  Search,
  Users,
  X,
} from "lucide-react";
import { StudentAvatar } from "@/components/Avatar";
import type { PublicDirectoryStudent, TeamWithStats } from "@/types/domain";

export function DirectoryClient({
  initialStudents,
  teams,
}: {
  initialStudents: PublicDirectoryStudent[];
  teams: TeamWithStats[];
}) {
  const [search, setSearch] = useState("");
  const [teamId, setTeamId] = useState("all");
  const [interest, setInterest] = useState("all");
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [selected, setSelected] = useState<PublicDirectoryStudent | null>(null);

  const interests = useMemo(() => {
    const set = new Set<string>();
    for (const s of initialStudents) {
      if (s.trackOrDomain) set.add(s.trackOrDomain);
      for (const fi of s.fintechInterests) set.add(fi);
    }
    return Array.from(set).sort();
  }, [initialStudents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialStudents.filter((s) => {
      if (teamId === "unassigned" && s.assignedTeamId) return false;
      if (teamId !== "all" && teamId !== "unassigned" && s.assignedTeamId !== teamId)
        return false;
      if (
        interest !== "all" &&
        s.trackOrDomain !== interest &&
        !s.fintechInterests.includes(interest)
      )
        return false;
      if (leadersOnly && !s.isTeamLeader) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        (s.collegeOrOrg || "").toLowerCase().includes(q) ||
        (s.city || "").toLowerCase().includes(q) ||
        (s.state || "").toLowerCase().includes(q) ||
        (s.preferredRole || "").toLowerCase().includes(q) ||
        s.skills.some((sk) => sk.toLowerCase().includes(q)) ||
        s.fintechInterests.some((fi) => fi.toLowerCase().includes(q))
      );
    });
  }, [initialStudents, search, teamId, interest, leadersOnly]);

  const csvUrl = `/api/students/directory?format=csv${
    search ? `&search=${encodeURIComponent(search)}` : ""
  }${
    teamId !== "all" && teamId !== "unassigned"
      ? `&teamId=${encodeURIComponent(teamId)}`
      : ""
  }`;

  return (
    <div className="space-y-5">
      {/* Mobile-First Search & Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, skill, college, city, or role..."
            className="min-h-[44px] w-full rounded-xl border border-slate-300 py-2.5 pr-3.5 pl-10 text-sm focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All Teams ({teams.length})</option>
            <option value="unassigned">Unassigned</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.approvedMemberCount})
              </option>
            ))}
          </select>

          <select
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All FinTech Interests</option>
            {interests.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={leadersOnly}
              onChange={(e) => setLeadersOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Team Leaders Only
          </label>

          <a
            href={csvUrl}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV ({filtered.length})
          </a>
        </div>
      </div>

      {/* Responsive Card Grid (Mobile 1-col -> Tablet 2-col -> Desktop 3-col) */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users className="mx-auto h-10 w-10 text-indigo-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No approved students match your filters
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Only email-verified and Admin-approved students appear in the Student Directory.
            Student email addresses are kept private.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <article
              key={s.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-200 hover:shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <StudentAvatar
                      name={s.fullName}
                      photoUrl={s.photoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900">
                        {s.fullName}
                      </h2>
                      <p className="truncate text-xs font-medium text-indigo-600">
                        {s.preferredRole || s.trackOrDomain || "Cohort 3 Member"}
                      </p>
                    </div>
                  </div>
                  {s.isTeamLeader && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
                      <Award className="h-3 w-3" /> Leader
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <div className="truncate font-medium text-slate-800">
                    {s.collegeOrOrg || "CFI Cohort 3"}
                  </div>
                  {(s.city || s.state) && (
                    <div className="flex items-center gap-1 text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <span className="truncate">
                        {[s.city, s.state].filter(Boolean).join(", ")}
                      </span>
                    </div>
                  )}
                </div>

                {(s.fintechInterests.length > 0 || s.trackOrDomain) && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {(s.fintechInterests.length > 0
                      ? s.fintechInterests
                      : [s.trackOrDomain!]
                    )
                      .slice(0, 2)
                      .map((fi) => (
                        <span
                          key={fi}
                          className="rounded-lg bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800"
                        >
                          {fi}
                        </span>
                      ))}
                  </div>
                )}

                {s.skills.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {s.skills.slice(0, 4).map((sk) => (
                      <span
                        key={sk}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {sk}
                      </span>
                    ))}
                    {s.skills.length > 4 && (
                      <span className="text-[11px] text-slate-400">
                        +{s.skills.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold text-slate-500">
                  {s.assignedTeamName || "Unassigned"}
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(s)}
                  className="inline-flex min-h-[38px] items-center rounded-xl bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Profile Details
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Privacy-Safe Profile Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <StudentAvatar
                  name={selected.fullName}
                  photoUrl={selected.photoUrl}
                  size="lg"
                />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selected.fullName}
                  </h2>
                  <p className="text-xs font-semibold text-indigo-600">
                    {selected.preferredRole || selected.trackOrDomain || "Builder"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close profile"
                onClick={() => setSelected(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-700">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-xs">
                <div>
                  <span className="text-slate-500">Assigned Team</span>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {selected.assignedTeamName || "Unassigned"}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Experience</span>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {selected.experienceLevel || "—"}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">College / Org</span>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {selected.collegeOrOrg || "—"}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Location</span>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {[selected.city, selected.state].filter(Boolean).join(", ") || "—"}
                  </div>
                </div>
              </div>

              {selected.bio && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Introduction
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {selected.bio}
                  </p>
                </div>
              )}

              {selected.projectInterests && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Project Interests
                  </div>
                  <p className="mt-1 text-sm text-slate-700">
                    {selected.projectInterests}
                  </p>
                </div>
              )}

              {selected.skills.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Technical Skills
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selected.nonTechnicalSkills.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Non-Technical Skills
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.nonTechnicalSkills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(selected.linkedinUrl || selected.githubUrl) && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {selected.linkedinUrl && (
                    <a
                      href={selected.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      LinkedIn <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {selected.githubUrl && (
                    <a
                      href={selected.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      GitHub <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
