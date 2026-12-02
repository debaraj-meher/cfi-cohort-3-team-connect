"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Mail, RefreshCw, Search, ExternalLink } from "lucide-react";
import type { DevEmailMessage } from "@/types/domain";

export function DevInboxClient({
  initialMessages,
  initialFilterEmail,
  emailDriver,
}: {
  initialMessages: DevEmailMessage[];
  initialFilterEmail: string;
  emailDriver: string;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<DevEmailMessage[]>(initialMessages);
  const [filterEmail, setFilterEmail] = useState(initialFilterEmail);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialMessages[0]?.id ?? null
  );
  const [verifyingToken, setVerifyingToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = messages.filter((m) =>
    filterEmail.trim()
      ? m.recipientEmail.toLowerCase().includes(filterEmail.trim().toLowerCase()) ||
        m.recipientName.toLowerCase().includes(filterEmail.trim().toLowerCase())
      : true
  );

  const selected =
    filtered.find((m) => m.id === selectedId) || filtered[0] || null;

  async function refreshInbox() {
    const res = await fetch("/api/dev-inbox");
    const data = await res.json();
    if (res.ok) {
      setMessages(data.messages || []);
    }
  }

  async function verifyDirectly(msg: DevEmailMessage) {
    setVerifyingToken(msg.token);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/students/verify?token=${encodeURIComponent(msg.token)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Verification failed.");
      } else {
        setNotice(
          `${msg.recipientEmail} is now email-verified and awaiting Admin approval.`
        );
        await refreshInbox();
        router.refresh();
      }
    } finally {
      setVerifyingToken(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={filterEmail}
              onChange={(e) => setFilterEmail(e.target.value)}
              placeholder="Filter by recipient name or email..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            Driver: <strong className="uppercase">{emailDriver}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={refreshInbox}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Inbox
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Mail className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            No verification emails in the Dev Inbox yet
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Register a student or run a Bulk PDF Import to inspect outgoing verification emails
            here.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {filtered.map((msg) => {
              const isSelected = selected?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => setSelectedId(msg.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/50 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {msg.recipientName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        msg.status === "verified"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {msg.status === "verified" ? "Verified" : "Pending"}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-600">
                    {msg.recipientEmail}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{msg.deliveryMode}</span>
                    <span>{new Date(msg.createdAt).toLocaleString()}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            {selected && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-xs font-medium text-slate-500">
                      To: {selected.recipientName} &lt;{selected.recipientEmail}&gt;
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">
                      {selected.subject}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selected.status !== "verified" && (
                      <button
                        type="button"
                        disabled={verifyingToken === selected.token}
                        onClick={() => verifyDirectly(selected)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {verifyingToken === selected.token
                          ? "Verifying..."
                          : "Verify Email Now"}
                      </button>
                    )}
                    <Link
                      href={`/verify?token=${encodeURIComponent(selected.token)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open Verify Page <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div
                    dangerouslySetInnerHTML={{ __html: selected.bodyHtml }}
                  />
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Verification URL
                  </div>
                  <div className="mt-1 break-all font-mono-code text-xs text-blue-700">
                    {selected.verificationUrl}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
