"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Users,
  UsersRound,
  UserPlus,
  UserCheck,
  MailCheck,
} from "lucide-react";
import type { SessionUser } from "@/types/domain";

export function MobileBottomNav({ session }: { session: SessionUser | null }) {
  const pathname = usePathname();

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/directory", label: "Students", icon: Users },
    { href: "/teams", label: "Teams", icon: UsersRound },
    session
      ? {
          href: session.role === "admin" ? "/admin" : "/student",
          label: session.role === "admin" ? "Admin" : "Profile",
          icon: UserCheck,
        }
      : { href: "/register", label: "Register", icon: UserPlus },
    { href: "/dev-inbox", label: "Inbox", icon: MailCheck },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition ${
                active
                  ? "text-indigo-600"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full transition ${
                  active ? "bg-indigo-50 text-indigo-600" : ""
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
