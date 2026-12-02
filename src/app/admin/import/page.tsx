import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { BulkPdfImportClient } from "@/components/BulkPdfImportClient";
import { getCurrentSession } from "@/lib/auth/session";
import { getDataDriver, getEmailDriver } from "@/lib/config";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AdminImportPage() {
  const session = await getCurrentSession();
  if (!session || session.role !== "admin") {
    redirect("/admin/login");
  }

  const repo = getRepository();
  const [teams, batches] = await Promise.all([
    repo.listTeams(),
    repo.listImportBatches(),
  ]);

  return (
    <AdminShell
      session={session}
      dataDriver={getDataDriver()}
      emailDriver={getEmailDriver()}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Bulk Student Import (PDF Roster & Narrative Introductions)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload structured student roster PDFs or narrative introduction PDFs, preview and edit
            extracted profiles, detect duplicates, export CSV, and import as Pending Verification &
            Approval.
          </p>
        </div>
        <BulkPdfImportClient teams={teams} initialBatches={batches} />
      </div>
    </AdminShell>
  );
}
