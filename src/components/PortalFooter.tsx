import Link from "next/link";

export function PortalFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white pb-20 md:pb-8">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-xs font-bold text-white shadow-xs">
                CFI
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  CFI Cohort 3
                </div>
                <div className="text-xs text-slate-500">Team Connect Portal</div>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              FinTech & InsurTech student networking, 40-team formation, and
              cohort operations platform.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Students
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <Link href="/register" className="hover:text-indigo-600">
                  Register for Cohort 3
                </Link>
              </li>
              <li>
                <Link href="/directory" className="hover:text-indigo-600">
                  Student Directory
                </Link>
              </li>
              <li>
                <Link href="/teams" className="hover:text-indigo-600">
                  Explore 40 Teams
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-indigo-600">
                  Student Sign In
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Verification & Ops
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>
                <Link href="/dev-inbox" className="hover:text-indigo-600">
                  Dev Verification Inbox
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-indigo-600">
                  Admin Console
                </Link>
              </li>
              <li>
                <Link href="/admin/import" className="hover:text-indigo-600">
                  Bulk PDF & Text Import
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              Governance Rules
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Target 40 teams • 8–10 students per team • 1 preferred team per
              student • Email verification & Admin approval required.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-6 text-xs text-slate-400 sm:flex-row">
          <span>© {new Date().getFullYear()} CFI Cohort 3 Team Connect</span>
          <span>Built with Next.js, TypeScript, Tailwind CSS & Supabase</span>
        </div>
      </div>
    </footer>
  );
}
