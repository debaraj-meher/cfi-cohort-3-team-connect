export type DataDriver = "supabase" | "local";
export type EmailDriver = "dev_inbox" | "smtp";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && anon && service);
}

export function getDataDriver(): DataDriver {
  const explicit = process.env.DATA_DRIVER?.trim().toLowerCase();
  if (explicit === "local") return "local";
  if (explicit === "supabase") {
    if (!isSupabaseConfigured()) {
      throw new Error(
        "DATA_DRIVER=supabase is set, but NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY is missing."
      );
    }
    return "supabase";
  }
  return isSupabaseConfigured() ? "supabase" : "local";
}

export function getEmailDriver(): EmailDriver {
  const explicit = process.env.EMAIL_DRIVER?.trim().toLowerCase();
  if (explicit === "smtp") {
    if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim()) {
      return "smtp";
    }
  }
  return "dev_inbox";
}

export function getAppUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const isLocalhost =
    explicit && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(explicit);

  if (explicit && !isLocalhost) {
    return explicit.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  return "http://localhost:3000";
}

export function getStorageBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || "cohort-pdfs";
}

export function getAdminCredentials() {
  return {
    email: (process.env.ADMIN_EMAIL || "admin@cfi-cohort3.org")
      .trim()
      .toLowerCase(),
    password: process.env.ADMIN_PASSWORD || "ChangeMeAdmin123!",
    name: process.env.ADMIN_NAME || "Cohort 3 Coordinator",
  };
}

export function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "cfi-cohort-3-local-dev-secret-change-in-production"
  );
}
