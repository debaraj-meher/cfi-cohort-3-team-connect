"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  CheckSquare,
  FileUp,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Users,
  UsersRound,
  ArrowLeft,
  Database,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { SessionUser } from "@/types/domain";

const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/approvals", label: "Approvals & Students", icon: CheckSquare },
  { href: "/admin/leaders", label: "Team Leader Apps", icon: Award },
  { href: "/admin/teams", label: "Team Management", icon: UsersRound },
  { href: "/admin/import", label: "Bulk Import", icon: FileUp },
  { href: "/dev-inbox", label: "Dev Email Inbox", icon: MailCheck },
  { href: "/directory", label: "Public Directory", icon: Users },
];

export function AdminShell({
  session,
  dataDriver,
  emailDriver,
  children,
}: {
  session: SessionUser;
  dataDriver: string;
  emailDriver: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Mobile Compact Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
            CFI
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">Admin Console</div>
            <div className="text-[11px] text-slate-500">
              {dataDriver.toUpperCase()} • {emailDriver.toUpperCase()}
            </div>
          </div>
        </Link>
        <button
          type="button"
          aria-label="Open admin menu"
          onClick={() => setMobileOpen(true)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-slate-950 text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <span className="text-sm font-bold text-white">
                Cohort 3 Admin
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium ${
                      active
                        ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white"
                        : "text-slate-300 hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-slate-800 p-4">
              <div className="mb-3 text-xs text-slate-400">
                Signed in as <strong className="text-white">{session.fullName}</strong>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-700 py-2 text-xs font-semibold text-slate-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Portal
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-800 py-2 text-xs font-semibold text-white"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-200 transition-all duration-200 lg:flex ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white">
              CFI
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="text-sm font-bold text-white">Cohort 3</div>
                <div className="text-[11px] text-slate-400">Admin Console</div>
              </div>
            )}
          </Link>
          <button
            type="button"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white"
                } ${collapsed ? "justify-center" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3.5 text-xs">
          {!collapsed && (
            <>
              <div className="mb-3 space-y-1.5 rounded-xl bg-slate-900 p-2.5 text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Database className="h-3.5 w-3.5" /> DB
                  </span>
                  <span className="font-mono-code text-[11px] font-semibold uppercase text-teal-400">
                    {dataDriver}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <MailCheck className="h-3.5 w-3.5" /> Mail
                  </span>
                  <span className="font-mono-code text-[11px] font-semibold uppercase text-cyan-400">
                    {emailDriver}
                  </span>
                </div>
              </div>
              <div className="mb-1 truncate font-semibold text-white">
                {session.fullName}
              </div>
              <div className="mb-3 truncate text-[11px] text-slate-400">
                {session.email}
              </div>
            </>
          )}

          <div className={`flex gap-2 ${collapsed ? "flex-col" : ""}`}>
            <Link
              href="/"
              title="Back to Portal"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-700 px-2 py-2 text-xs text-slate-300 hover:bg-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {!collapsed && "Portal"}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-800 px-2 py-2 text-xs text-slate-200 hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              {!collapsed && "Sign Out"}
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
        {children}
      </main>
    </div>
  );
}
