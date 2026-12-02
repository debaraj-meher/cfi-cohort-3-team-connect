import { DevInboxClient } from "@/components/DevInboxClient";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { PortalFooter } from "@/components/PortalFooter";
import { PortalHeader } from "@/components/PortalHeader";
import { getCurrentSession } from "@/lib/auth/session";
import { getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DevInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  const session = await getCurrentSession();
  const repo = getRepository();
  const messages = await repo.listDevEmails();

  return (
    <div className="min-h-screen bg-slate-50">
      <PortalHeader session={session} />
      <main className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-12">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Development Verification Preview & Inbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect outgoing verification emails during local testing without external SMTP. Switch{" "}
            <code className="font-mono-code rounded bg-slate-200 px-1.5 py-0.5 text-xs">
              EMAIL_DRIVER=smtp
            </code>{" "}
            for real SMTP delivery in production.
          </p>
        </div>
        <DevInboxClient
          initialMessages={messages}
          initialFilterEmail={email || ""}
          emailDriver={getEmailDriver()}
        />
      </main>
      <PortalFooter />
      <MobileBottomNav session={session} />
    </div>
  );
}
