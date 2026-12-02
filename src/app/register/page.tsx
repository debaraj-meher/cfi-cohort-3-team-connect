import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { RegistrationForm } from "@/components/RegistrationForm";
import { getCurrentSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string }>;
}) {
  const { team } = await searchParams;
  const session = await getCurrentSession();
  const repo = getRepository();
  const teams = await repo.listTeams();

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        <div className="mb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            CFI Cohort 3 Onboarding
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Student Registration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Build your FinTech profile, choose one preferred team, and verify your email.
          </p>
        </div>
        <RegistrationForm teams={teams} initialTeamId={team || ""} />
      </main>
      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
