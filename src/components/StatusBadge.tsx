import type {
  ApprovalStatus,
  StudentSource,
  TeamLeaderStatus,
  TeamWithStats,
} from "@/types/domain";

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const styles: Record<ApprovalStatus, string> = {
    pending_verification:
      "bg-amber-50 text-amber-800 border-amber-200",
    pending_approval:
      "bg-blue-50 text-blue-800 border-blue-200",
    approved:
      "bg-emerald-50 text-emerald-800 border-emerald-200",
    rejected:
      "bg-rose-50 text-rose-800 border-rose-200",
  };
  const labels: Record<ApprovalStatus, string> = {
    pending_verification: "Pending Email Verification",
    pending_approval: "Awaiting Admin Approval",
    approved: "Approved",
    rejected: "Rejected",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function CapacityBadge({
  status,
  count,
  min,
  max,
}: {
  status: TeamWithStats["capacityStatus"];
  count: number;
  min: number;
  max: number;
}) {
  const styles: Record<TeamWithStats["capacityStatus"], string> = {
    empty: "bg-slate-100 text-slate-600 border-slate-200",
    underfilled: "bg-amber-50 text-amber-800 border-amber-200",
    target_met: "bg-emerald-50 text-emerald-800 border-emerald-200",
    full: "bg-indigo-50 text-indigo-800 border-indigo-200",
  };
  const labels: Record<TeamWithStats["capacityStatus"], string> = {
    empty: "Empty",
    underfilled: `Needs ${min - count}+`,
    target_met: "Target Met",
    full: "Full",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      <span className="font-semibold tabular-nums">
        {count}/{max}
      </span>
      <span>• {labels[status]}</span>
    </span>
  );
}

export function LeaderStatusBadge({ status }: { status: TeamLeaderStatus }) {
  const styles: Record<TeamLeaderStatus, string> = {
    pending: "bg-blue-50 text-blue-800 border-blue-200",
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    rejected: "bg-rose-50 text-rose-800 border-rose-200",
    withdrawn: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function SourceBadge({ source }: { source: StudentSource }) {
  const map: Record<StudentSource, { label: string; cls: string }> = {
    registration: {
      label: "Self-Registered",
      cls: "bg-slate-100 text-slate-700 border-slate-200",
    },
    pdf_import_structured: {
      label: "PDF Roster",
      cls: "bg-violet-50 text-violet-800 border-violet-200",
    },
    pdf_import_narrative: {
      label: "PDF Narrative",
      cls: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200",
    },
    text_import: {
      label: "Pasted Text",
      cls: "bg-cyan-50 text-cyan-800 border-cyan-200",
    },
    admin_created: {
      label: "Admin",
      cls: "bg-slate-100 text-slate-700 border-slate-200",
    },
  };
  const item = map[source];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${item.cls}`}
    >
      {item.label}
    </span>
  );
}
