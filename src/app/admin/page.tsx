import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Award,
  BarChart3,
  CheckSquare,
  FileUp,
  MailCheck,
  TrendingUp,
  Users,
  UsersRound,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { StudentAvatar } from "@/components/Avatar";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [stats, batches, pendingStudents, pendingTL] = await Promise.all([
    repo.getDashboardStats(),
    repo.listImportBatches(),
    repo.listStudents({ approvalStatus: "pending_approval", includeAdmins: false }),
    repo.listTeamLeaderApplications("pending"),
  ]);

  const maxTrend = Math.max(
    1,
    ...stats.registrationTrend.map((d) => d.count)
  );
  const totalStudentsForFunnel = Math.max(1, stats.totalRegisteredStudents);

  return (
    <AdminShell
      session={session}
      dataDriver={getDataDriver()}
      emailDriver={getEmailDriver()}
    >
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Operations Console
            </span>
            <h1 className="mt-0.5 text-2xl font-bold text-slate-900">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live metrics from database • Target {stats.targetTeamsCount} teams (8–10
              students each)
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/admin/import"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4" /> Bulk Import
            </Link>
            <Link
              href="/admin/approvals"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:from-indigo-700 hover:to-blue-700"
            >
              <CheckSquare className="h-4 w-4" /> Review Approvals (
              {stats.pendingApprovalStudents})
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Approved Students</span>
              <Users className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
              {stats.approvedStudents}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {stats.totalRegisteredStudents} total in system
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Awaiting Approval</span>
              <CheckSquare className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-indigo-700 tabular-nums sm:text-3xl">
              {stats.pendingApprovalStudents}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Email verified & ready
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Verification</span>
              <MailCheck className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums sm:text-3xl">
              {stats.pendingVerificationStudents}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {stats.importedPendingStudents} pending imports
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Team Leader Apps</span>
              <Award className="h-4 w-4 text-violet-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-violet-700 tabular-nums sm:text-3xl">
              {stats.pendingLeaderApplications}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {stats.approvedLeadersCount} leaders appointed
            </div>
          </div>
        </section>

        {/* Analytics Charts (Real Database Values Only) */}
        <section className="grid gap-5 lg:grid-cols-2">
          {/* Registration Trends */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                  Registration Trends (Real DB)
                </h2>
              </div>
              <span className="text-xs text-slate-400">Last 14 active days</span>
            </div>

            {stats.registrationTrend.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
                No student registrations recorded yet.
              </div>
            ) : (
              <div className="mt-6 flex h-40 items-end gap-2">
                {stats.registrationTrend.map((pt) => {
                  const hPct = Math.max(
                    12,
                    Math.round((pt.count / maxTrend) * 100)
                  );
                  return (
                    <div
                      key={pt.date}
                      className="flex flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="text-[11px] font-bold text-slate-700">
                        {pt.count}
                      </span>
                      <div
                        className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-indigo-600 to-cyan-500"
                        style={{ height: `${hPct}%` }}
                        title={`${pt.date}: ${pt.count} student(s)`}
                      />
                      <span className="text-[10px] text-slate-400">
                        {pt.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Onboarding Pipeline Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Onboarding Pipeline Breakdown
              </h2>
            </div>

            <div className="mt-5 space-y-3.5">
              {[
                {
                  label: "Approved & In Directory",
                  count: stats.approvedStudents,
                  color: "bg-emerald-500",
                },
                {
                  label: "Awaiting Admin Approval",
                  count: stats.pendingApprovalStudents,
                  color: "bg-indigo-600",
                },
                {
                  label: "Pending Email Verification",
                  count: stats.pendingVerificationStudents,
                  color: "bg-amber-500",
                },
                {
                  label: "Rejected",
                  count: stats.rejectedStudents,
                  color: "bg-rose-500",
                },
              ].map((row) => {
                const pct = Math.round((row.count / totalStudentsForFunnel) * 100);
                return (
                  <div key={row.label}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {row.label}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {row.count} ({stats.totalRegisteredStudents === 0 ? 0 : pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${row.color}`}
                        style={{
                          width: `${stats.totalRegisteredStudents === 0 ? 0 : pct}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Team Capacity Overview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UsersRound className="h-5 w-5 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Team Capacity Overview ({stats.targetTeamsCount} Target Teams)
              </h2>
            </div>
            <Link
              href="/admin/teams"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Configure & Manage Teams →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="text-xs font-medium text-emerald-800">
                Target Met (8–9)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-900 tabular-nums">
                {stats.teamsAtTargetCount}
              </div>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5">
              <div className="text-xs font-medium text-indigo-800">
                Full (10/10)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-900 tabular-nums">
                {stats.teamsFullCount}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <div className="text-xs font-medium text-amber-800">
                Underfilled (1–7)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-amber-900 tabular-nums">
                {stats.teamsUnderfilledCount}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-600">Empty (0)</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
                {stats.teamsEmptyCount}
              </div>
            </div>
          </div>
        </section>

        {/* Action Queues */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Ready for Admin Approval ({pendingStudents.length})
              </h2>
              <Link
                href="/admin/approvals"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Queue →
              </Link>
            </div>
            {pendingStudents.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No email-verified students waiting for approval.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {pendingStudents.slice(0, 5).map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <StudentAvatar
                        name={s.fullName}
                        photoUrl={s.photoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {s.fullName}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          Prefers: {s.preferredTeamName || "None"}
                        </div>
                      </div>
                    </div>
                    <Link
                      href="/admin/approvals"
                      className="shrink-0 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Pending Team Leader Apps ({pendingTL.length})
              </h2>
              <Link
                href="/admin/leaders"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Review All →
              </Link>
            </div>
            {pendingTL.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No pending Team Leader applications.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {pendingTL.slice(0, 5).map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <StudentAvatar
                        name={a.studentName}
                        photoUrl={a.studentPhotoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {a.studentName}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          Prefers {a.preferredTeamName || "Any Team"}
                        </div>
                      </div>
                    </div>
                    <Link
                      href="/admin/leaders"
                      className="shrink-0 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Recent Import Batches */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Recent Bulk Import Batches
            </h2>
            <Link
              href="/admin/import"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Open Importer →
            </Link>
          </div>
          {batches.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No bulk imports committed yet.
            </p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {batches.slice(0, 6).map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div className="truncate font-semibold text-slate-900">
                    {b.fileName}
                  </div>
                  <div className="mt-1 text-slate-500">
                    {b.importedCount} imported • {b.duplicatesSkipped} skipped
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
