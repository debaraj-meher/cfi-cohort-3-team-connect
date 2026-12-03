import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  MailCheck,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { StudentAvatar, TeamAvatar } from "@/components/Avatar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { CapacityBadge } from "@/components/StatusBadge";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getCurrentSession();
  let stats = {
    totalRegisteredStudents: 0,
    approvedStudents: 0,
    pendingApprovalStudents: 0,
    pendingVerificationStudents: 0,
    rejectedStudents: 0,
    importedPendingStudents: 0,
    pendingLeaderApplications: 0,
    approvedLeadersCount: 0,
    targetTeamsCount: 40,
    teamsAtTargetCount: 0,
    teamsUnderfilledCount: 0,
    teamsEmptyCount: 40,
    teamsFullCount: 0,
    assignedStudentsCount: 0,
    totalCohortCapacityMin: 320,
    totalCohortCapacityMax: 400,
    devInboxCount: 0,
    importBatchesCount: 0,
    registrationTrend: [] as Array<{ date: string; count: number }>,
  };
  let teams: Awaited<ReturnType<ReturnType<typeof getRepository>["listTeams"]>> = [];
  let approvedStudents: Awaited<
    ReturnType<ReturnType<typeof getRepository>["listStudents"]>
  > = [];
  let setupError: string | null = null;

  try {
    const repo = getRepository();
    [stats, teams, approvedStudents] = await Promise.all([
      repo.getDashboardStats(),
      repo.listTeams(),
      repo.listStudents({ onlyDirectoryApproved: true, includeAdmins: false }),
    ]);
  } catch (err) {
    setupError =
      err instanceof Error
        ? err.message
        : "Database connection failed. Check Supabase environment variables and schema.sql.";
  }

  const featuredStudents = approvedStudents.slice(0, 4);
  const featuredTeams = teams.slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        {setupError && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Database Setup Notice:</strong> {setupError}
          </div>
        )}
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 p-6 text-white shadow-md sm:p-10">
          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-cyan-100 backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5" />
                CFI Cohort 3 • FinTech & InsurTech Network
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                Build your Cohort 3 team & FinTech network.
              </h1>

              <p className="text-sm leading-relaxed text-indigo-100 sm:text-base">
                Connect with verified Cohort 3 builders, explore {stats.targetTeamsCount} working
                teams (8–10 students each), apply as a Team Leader, and launch real FinTech &
                InsurTech projects together.
              </p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
                <Link
                  href="/register"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Register Now
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={session ? (session.role === "admin" ? "/admin" : "/student") : "/login"}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
                >
                  {session ? "Open My Portal" : "Student Login"}
                </Link>
              </div>
            </div>

            {/* Live Database Statistics */}
            <div className="grid grid-cols-2 gap-3 lg:w-80">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
                <div className="text-xs font-medium text-indigo-100">
                  Target Teams
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {stats.targetTeamsCount}
                </div>
                <div className="mt-0.5 text-[11px] text-cyan-200">
                  8–10 students/team
                </div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
                <div className="text-xs font-medium text-indigo-100">
                  Verified Directory
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {stats.approvedStudents}
                </div>
                <div className="mt-0.5 text-[11px] text-cyan-200">
                  Approved members
                </div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
                <div className="text-xs font-medium text-indigo-100">
                  Awaiting Approval
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {stats.pendingApprovalStudents}
                </div>
                <div className="mt-0.5 text-[11px] text-cyan-200">
                  Email verified
                </div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
                <div className="text-xs font-medium text-indigo-100">
                  Teams at Target
                </div>
                <div className="mt-1 text-2xl font-extrabold tabular-nums">
                  {stats.teamsAtTargetCount + stats.teamsFullCount}/{stats.targetTeamsCount}
                </div>
                <div className="mt-0.5 text-[11px] text-cyan-200">
                  8–10 filled
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How Team Connect Works */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Onboarding Flow
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
                How Team Connect Works
              </h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Create Your Profile",
                desc: "Add your skills, FinTech/InsurTech interests, role, and select one preferred team.",
                icon: UserPlus,
                accent: "bg-indigo-50 text-indigo-600",
              },
              {
                step: "02",
                title: "Verify Your Email",
                desc: "Confirm your email via the verification link (or Dev Inbox in local testing).",
                icon: MailCheck,
                accent: "bg-cyan-50 text-teal-700",
              },
              {
                step: "03",
                title: "Admin Approval",
                desc: "Cohort coordinators review verified profiles and approve entry into the directory.",
                icon: ShieldCheck,
                accent: "bg-violet-50 text-violet-600",
              },
              {
                step: "04",
                title: "Collaborate in Teams",
                desc: "Join your 8–10 member team, connect with your Team Leader, and build.",
                icon: UsersRound,
                accent: "bg-blue-50 text-blue-600",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-indigo-200"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono-code text-xs font-bold text-slate-300">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Discover Students */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-teal-600">
                Cohort Network
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
                Discover Students
              </h2>
            </div>
            <Link
              href="/directory"
              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View Directory <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {featuredStudents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Users className="mx-auto h-9 w-9 text-indigo-300" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Directory awaits its first approved Cohort 3 students
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                No fake profiles are shown. Register, verify your email, and get approved to
                appear here.
              </p>
              <Link
                href="/register"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <UserPlus className="h-3.5 w-3.5" /> Be the First to Register
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {featuredStudents.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <StudentAvatar
                        name={s.fullName}
                        photoUrl={s.photoUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {s.fullName}
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {s.preferredRole || s.trackOrDomain || "Builder"}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-slate-600">
                      {[s.collegeOrOrg, s.city, s.state]
                        .filter(Boolean)
                        .join(" • ") || "CFI Cohort 3"}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {s.skills.slice(0, 3).map((sk) => (
                        <span
                          key={sk}
                          className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Link
                    href="/directory"
                    className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    View in Directory <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Explore Teams */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                {stats.targetTeamsCount} Working Groups
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
                Explore Teams
              </h2>
            </div>
            <Link
              href="/teams"
              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All {stats.targetTeamsCount} Teams <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredTeams.map((t) => {
              const pct = Math.min(
                100,
                Math.round((t.memberCount / t.maxCapacity) * 100)
              );
              return (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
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
                    <h3 className="mt-3 text-base font-bold text-slate-900">
                      {t.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.projectInterest || t.track}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{t.availableSeats} seats left</span>
                      <Link
                        href="/teams"
                        className="font-semibold text-indigo-600 hover:underline"
                      >
                        Explore →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Team Leader Opportunity & Final CTA */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-6 sm:p-8">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-xs">
              <Award className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Step Up as a Team Leader
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Any Cohort 3 student can apply to lead one of the {stats.targetTeamsCount} teams.
              Coordinate weekly sprints, align 8–10 builders, and represent your team in cohort
              demos.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Apply During Registration <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/student"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-4 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50"
              >
                Apply from Student Portal
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-teal-200 bg-gradient-to-br from-cyan-50 via-white to-teal-50 p-6 sm:p-8">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-xs">
              <Compass className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Ready to Join CFI Cohort 3?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Complete your 4-step student profile, upload an optional photo, choose your preferred
              team, and verify your email in seconds.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Start Registration
              </Link>
              <Link
                href="/dev-inbox"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50"
              >
                Open Dev Verification Inbox
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
