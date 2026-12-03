import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDriver } from "@/lib/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function detectImageType(buffer: Buffer, mimeType: string): { ext: string; contentType: string } | null {
  if (buffer.byteLength < 12) return null;

  // JPEG magic bytes: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", contentType: "image/jpeg" };
  }
  // PNG magic bytes: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: "png", contentType: "image/png" };
  }
  // WEBP magic bytes: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", contentType: "image/webp" };
  }

  const mapped = ALLOWED_MIME.get(mimeType.toLowerCase());
  if (mapped) {
    return { ext: mapped, contentType: mimeType.toLowerCase() };
  }
  return null;
}

export async function storeStudentPhoto(
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  if (buffer.byteLength === 0) {
    throw new Error("Uploaded photo file is empty.");
  }
  if (buffer.byteLength > MAX_PHOTO_BYTES) {
    throw new Error("Photo size must be 2 MB or smaller.");
  }

  const detected = detectImageType(buffer, mimeType);
  if (!detected) {
    throw new Error("Only JPG, JPEG, PNG, and WEBP images are supported.");
  }

  const fileName = `${Date.now()}-${randomUUID().slice(0, 10)}.${detected.ext}`;
  const hasSupabaseStorage = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );

  if (getDataDriver() === "supabase" || hasSupabaseStorage) {
    const admin = getSupabaseAdminClient();
    const bucket = process.env.SUPABASE_PHOTO_BUCKET?.trim() || "student-photos";
    const objectPath = `profiles/${fileName}`;

    const { error } = await admin.storage
      .from(bucket)
      .upload(objectPath, buffer, {
        contentType: detected.contentType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase photo upload failed: ${error.message}`);
    }

    const { data: pub } = admin.storage.from(bucket).getPublicUrl(objectPath);
    return pub.publicUrl;
  }

  if (process.env.VERCEL) {
    throw new Error(
      "Supabase Storage is not configured for photo uploads. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel."
    );
  }

  const photosDir = path.join(process.cwd(), ".data", "photos");
  fs.mkdirSync(photosDir, { recursive: true });
  fs.writeFileSync(path.join(photosDir, fileName), buffer);
  return `/api/photos/${fileName}`;
}
