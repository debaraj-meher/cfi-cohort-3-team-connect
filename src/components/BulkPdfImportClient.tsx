"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FileUp,
  Upload,
  X,
} from "lucide-react";
import { buildCsv } from "@/lib/csv";
import type {
  ExtractedStudentCandidate,
  ImportBatch,
  PdfParseResult,
  TeamWithStats,
} from "@/types/domain";

export function BulkPdfImportClient({
  teams,
  initialBatches,
}: {
  teams: TeamWithStats[];
  initialBatches: ImportBatch[];
}) {
  const router = useRouter();
  const [inputMode, setInputMode] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [mode, setMode] = useState<
    "auto" | "structured_roster" | "narrative_intro"
  >("auto");
  const [parsing, setParsing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [committing, setCommitting] = useState(false);
  const [sendVerificationEmails, setSendVerificationEmails] = useState(true);

  const [parseResult, setParseResult] = useState<PdfParseResult | null>(null);
  const [rows, setRows] = useState<ExtractedStudentCandidate[]>([]);
  const [filter, setFilter] = useState<
    "all" | "ready" | "review" | "duplicates"
  >("all");
  const [batches, setBatches] = useState<ImportBatch[]>(initialBatches);
  const [inspectRow, setInspectRow] =
    useState<ExtractedStudentCandidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [commitSuccess, setCommitSuccess] = useState<{
    message: string;
    importedCount: number;
    skippedCount: number;
  } | null>(null);

  const stats = useMemo(() => {
    const ready = rows.filter(
      (r) =>
        r.includeInImport &&
        r.duplicateStatus === "unique" &&
        r.email.includes("@") &&
        r.fullName.trim().length > 0
    ).length;
    const review = rows.filter(
      (r) => r.duplicateStatus === "unique" && r.warnings.length > 0
    ).length;
    const dupDb = rows.filter(
      (r) => r.duplicateStatus === "duplicate_existing"
    ).length;
    const dupFile = rows.filter(
      (r) => r.duplicateStatus === "duplicate_in_file"
    ).length;
    return { total: rows.length, ready, review, dupDb, dupFile };
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (filter === "ready")
        return r.includeInImport && r.duplicateStatus === "unique";
      if (filter === "review")
        return r.duplicateStatus === "unique" && r.warnings.length > 0;
      if (filter === "duplicates") return r.duplicateStatus !== "unique";
      return true;
    });
  }, [rows, filter]);

  async function handleParse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCommitSuccess(null);

    if (inputMode === "pdf" && !file) {
      setError("Please select or drop a PDF file.");
      return;
    }
    if (inputMode === "text" && !pastedText.trim()) {
      setError("Please paste student introduction or roster text.");
      return;
    }

    setParsing(true);
    setProgressPct(25);
    const timer = setInterval(() => {
      setProgressPct((p) => (p < 85 ? p + 15 : p));
    }, 250);

    try {
      let res: Response;
      if (inputMode === "text") {
        res = await fetch("/api/admin/import/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pastedText,
            mode,
            fileName: "pasted-student-introductions.txt",
          }),
        });
      } else {
        const formData = new FormData();
        formData.append("file", file!);
        formData.append("mode", mode);
        res = await fetch("/api/admin/import/parse", {
          method: "POST",
          body: formData,
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Extraction failed.");
        return;
      }

      setProgressPct(100);
      setParseResult(data.result);
      setRows(data.result.candidates || []);
    } catch {
      setError("Network error while extracting student records.");
    } finally {
      clearInterval(timer);
      setTimeout(() => {
        setParsing(false);
        setProgressPct(0);
      }, 250);
    }
  }

  function updateRow(
    tempId: string,
    patch: Partial<ExtractedStudentCandidate>
  ) {
    setRows((prev) => {
      const next = prev.map((r) =>
        r.tempId === tempId ? { ...r, ...patch } : r
      );
      const seen = new Set<string>();
      return next.map((r) => {
        const em = r.email.trim().toLowerCase();
        if (r.duplicateStatus === "duplicate_existing") return r;
        if (em && seen.has(em)) {
          return {
            ...r,
            duplicateStatus: "duplicate_in_file",
            duplicateReason: "Duplicate email within this batch",
            includeInImport: false,
          };
        }
        if (em) seen.add(em);
        if (r.duplicateStatus === "duplicate_in_file") {
          return {
            ...r,
            duplicateStatus: "unique",
            duplicateReason: null,
          };
        }
        return r;
      });
    });
  }

  function handleExportPreviewCsv() {
    if (rows.length === 0) return;
    const csv = buildCsv(
      [
        "Row #",
        "Full Name",
        "Email",
        "Phone",
        "Track",
        "Preferred Team",
        "Apply Team Leader",
        "Duplicate Status",
        "Include In Import",
      ],
      rows.map((r) => {
        const team = teams.find((t) => t.id === r.preferredTeamId);
        return [
          r.rowNumber,
          r.fullName,
          r.email,
          r.phone,
          r.trackOrDomain,
          team ? team.name : "",
          r.applyTeamLeader ? "Yes" : "No",
          r.duplicateStatus,
          r.includeInImport ? "Yes" : "No",
        ];
      })
    );

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(parseResult?.fileName || "extraction").replace(
      /\.(pdf|txt)$/i,
      ""
    )}-preview.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCommitImport() {
    if (!parseResult) return;
    const selected = rows.filter(
      (r) => r.includeInImport && r.duplicateStatus === "unique"
    );
    if (selected.length === 0) {
      setError("No valid, non-duplicate rows are selected for import.");
      return;
    }

    setCommitting(true);
    setError(null);
    setCommitSuccess(null);
    try {
      const res = await fetch("/api/admin/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: parseResult.fileName,
          storagePath: parseResult.storagePath,
          pdfType: parseResult.detectedPdfType,
          importMode: inputMode,
          totalExtracted: rows.length,
          sendVerificationEmails,
          rows: selected.map((r) => ({
            fullName: r.fullName,
            email: r.email,
            phone: r.phone || null,
            trackOrDomain: r.trackOrDomain || null,
            collegeOrOrg: r.collegeOrOrg || null,
            city: r.city || null,
            state: r.state || null,
            skills: r.skills,
            nonTechnicalSkills: r.nonTechnicalSkills,
            fintechInterests: r.fintechInterests,
            preferredRole: r.preferredRole || null,
            experienceLevel: r.experienceLevel || null,
            projectInterests: r.projectInterests || null,
            bio: r.bio || null,
            linkedinUrl: r.linkedinUrl || null,
            githubUrl: r.githubUrl || null,
            preferredTeamId: r.preferredTeamId || null,
            applyTeamLeader: r.applyTeamLeader,
            leaderMotivation: r.leaderMotivation || null,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import commit failed.");
        return;
      }

      setCommitSuccess({
        message: data.message,
        importedCount: data.importedCount,
        skippedCount: (data.skippedDuplicates || []).length,
      });
      setParseResult(null);
      setRows([]);
      setFile(null);
      setPastedText("");

      const bRes = await fetch("/api/admin/import/batches");
      const bData = await bRes.json();
      if (bRes.ok) setBatches(bData.batches || []);
      router.refresh();
    } catch {
      setError("Network error while committing import.");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mode Switcher: PDF Upload vs Paste Text */}
      <form
        onSubmit={handleParse}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setInputMode("pdf")}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              inputMode === "pdf"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <Upload className="h-4 w-4" /> Upload PDF (Desktop & Mobile)
          </button>
          <button
            type="button"
            onClick={() => setInputMode("text")}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              inputMode === "text"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <FileText className="h-4 w-4" /> Paste Introduction Text
          </button>
        </div>

        {inputMode === "pdf" ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) setFile(dropped);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
              dragOver
                ? "border-indigo-500 bg-indigo-50"
                : "border-slate-300 bg-slate-50/70"
            }`}
          >
            <Upload className="mx-auto h-8 w-8 text-indigo-500" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {file ? file.name : "Drag & drop a PDF here, or tap to choose"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supports structured student roster PDFs & narrative introduction PDFs.
            </p>
            <label className="mt-4 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              Choose PDF File
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>
        ) : (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Paste Student Introductions or Roster Lines
            </label>
            <textarea
              rows={6}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={`Example:\nName: Meera Krishnan\nEmail: meera@example.org\nTrack: Data Science\nPreferred Team: Team 12\nSkills: Python, SQL, Machine Learning`}
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm focus:border-indigo-600 focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="sm:w-64">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Extraction Mode
            </label>
            <select
              value={mode}
              onChange={(e) =>
                setMode(
                  e.target.value as
                    | "auto"
                    | "structured_roster"
                    | "narrative_intro"
                )
              }
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="auto">Auto-Detect Format</option>
              <option value="structured_roster">Structured Roster (Table)</option>
              <option value="narrative_intro">Narrative Introductions</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={parsing}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50"
          >
            <FileUp className="h-4 w-4" />
            {parsing ? "Extracting..." : "Extract & Preview"}
          </button>
        </div>

        {parsing && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-indigo-700">
              <span>Parsing & checking duplicates...</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {commitSuccess && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            <span>
              <strong>{commitSuccess.message}</strong> ({commitSuccess.skippedCount}{" "}
              skipped)
            </span>
          </div>
          <div className="flex gap-2">
            <Link
              href="/dev-inbox"
              className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Dev Inbox
            </Link>
            <Link
              href="/admin/approvals"
              className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900"
            >
              Approvals Queue
            </Link>
          </div>
        </div>
      )}

      {/* Extraction Preview */}
      {parseResult && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Extraction Preview — {parseResult.fileName}
              </h2>
              <p className="text-xs text-slate-500">
                {stats.ready} ready • {stats.dupDb + stats.dupFile} duplicate(s) flagged
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportPreviewCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> Preview CSV
              </button>
              <button
                type="button"
                disabled={committing || stats.ready === 0}
                onClick={handleCommitImport}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileUp className="h-3.5 w-3.5" />
                {committing
                  ? "Importing..."
                  : `Commit ${stats.ready} as Pending`}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { k: "all", l: `All (${stats.total})` },
                  { k: "ready", l: `Ready (${stats.ready})` },
                  { k: "review", l: `Review (${stats.review})` },
                  {
                    k: "duplicates",
                    l: `Duplicates (${stats.dupDb + stats.dupFile})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setFilter(tab.k)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    filter === tab.k
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {tab.l}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={sendVerificationEmails}
                onChange={(e) => setSendVerificationEmails(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Queue verification emails
            </label>
          </div>

          {/* Mobile Preview Cards */}
          <div className="space-y-3 md:hidden">
            {filteredRows.map((r) => {
              const isDup = r.duplicateStatus !== "unique";
              return (
                <div
                  key={r.tempId}
                  className={`space-y-2.5 rounded-2xl border p-4 ${
                    isDup
                      ? "border-rose-200 bg-rose-50/40"
                      : "border-slate-200 bg-slate-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        disabled={isDup}
                        checked={r.includeInImport && !isDup}
                        onChange={(e) =>
                          updateRow(r.tempId, {
                            includeInImport: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded"
                      />
                      Row #{r.rowNumber}
                    </label>
                    <button
                      type="button"
                      onClick={() => setInspectRow(r)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600"
                    >
                      <Eye className="h-3.5 w-3.5" /> Raw
                    </button>
                  </div>
                  <input
                    type="text"
                    value={r.fullName}
                    onChange={(e) =>
                      updateRow(r.tempId, { fullName: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                  />
                  <input
                    type="email"
                    value={r.email}
                    onChange={(e) =>
                      updateRow(r.tempId, { email: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
                  />
                  <select
                    value={r.preferredTeamId || ""}
                    onChange={(e) =>
                      updateRow(r.tempId, {
                        preferredTeamId: e.target.value || null,
                      })
                    }
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
                  >
                    <option value="">No Preferred Team</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {isDup && (
                    <div className="flex items-center gap-1 text-xs font-semibold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {r.duplicateReason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Editable Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Import</th>
                  <th className="px-3 py-2.5">Full Name</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Preferred Team</th>
                  <th className="px-3 py-2.5">TL</th>
                  <th className="px-3 py-2.5">Status / Duplicate</th>
                  <th className="px-3 py-2.5 text-right">Raw</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r) => {
                  const isDup = r.duplicateStatus !== "unique";
                  return (
                    <tr
                      key={r.tempId}
                      className={isDup ? "bg-rose-50/40" : "hover:bg-slate-50"}
                    >
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          disabled={isDup}
                          checked={r.includeInImport && !isDup}
                          onChange={(e) =>
                            updateRow(r.tempId, {
                              includeInImport: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={r.fullName}
                          onChange={(e) =>
                            updateRow(r.tempId, { fullName: e.target.value })
                          }
                          className="w-40 rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="email"
                          value={r.email}
                          onChange={(e) =>
                            updateRow(r.tempId, { email: e.target.value })
                          }
                          className="w-48 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={r.preferredTeamId || ""}
                          onChange={(e) =>
                            updateRow(r.tempId, {
                              preferredTeamId: e.target.value || null,
                            })
                          }
                          className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="">None</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={r.applyTeamLeader}
                          onChange={(e) =>
                            updateRow(r.tempId, {
                              applyTeamLeader: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      </td>
                      <td className="max-w-xs px-3 py-2.5">
                        {isDup ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {r.duplicateReason}
                          </span>
                        ) : r.warnings.length > 0 ? (
                          <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            {r.warnings[0]}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Ready ({r.confidence})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectRow(r)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-bold text-slate-900">
          Import History ({batches.length})
        </h2>
        {batches.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No imports yet.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
              >
                <div className="truncate font-semibold text-slate-900">
                  {b.fileName}
                </div>
                <div className="mt-1 text-slate-600">
                  {b.importedCount} imported • {b.duplicatesSkipped} skipped
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {new Date(b.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {inspectRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Extracted Source — Row #{inspectRow.rowNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-4 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono-code text-xs whitespace-pre-wrap text-slate-800">
              {inspectRow.rawSnippet}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
