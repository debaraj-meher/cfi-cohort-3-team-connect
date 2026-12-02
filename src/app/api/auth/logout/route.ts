import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";
import { getDataDriver } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  await clearSessionCookie();
  if (getDataDriver() === "supabase") {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }
  return NextResponse.json({ ok: true });
}
