import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDriver, getStorageBucket } from "@/lib/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function storeUploadedPdf(
  fileName: string,
  buffer: Buffer
): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectKey = `imports/${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;

  if (getDataDriver() === "supabase") {
    const admin = getSupabaseAdminClient();
    const bucket = getStorageBucket();
    const { error } = await admin.storage
      .from(bucket)
      .upload(objectKey, buffer, {
        contentType: "application/pdf",
        upsert: false,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return `${bucket}/${objectKey}`;
  }

  const uploadsDir = path.join(process.cwd(), ".data", "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });
  const localFileName = `${Date.now()}-${randomUUID().slice(0, 8)}-${safeName}`;
  const fullPath = path.join(uploadsDir, localFileName);
  fs.writeFileSync(fullPath, buffer);
  return `local/${localFileName}`;
}
