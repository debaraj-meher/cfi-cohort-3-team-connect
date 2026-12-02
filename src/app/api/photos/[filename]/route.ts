import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

const SAFE_NAME_RE = /^[0-9]+-[a-f0-9]+\.(jpg|jpeg|png|webp)$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_NAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  const fullPath = path.join(process.cwd(), ".data", "photos", filename);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }

  const ext = filename.split(".").pop()?.toLowerCase();
  const contentType =
    ext === "png"
      ? "image/png"
      : ext === "webp"
      ? "image/webp"
      : "image/jpeg";

  const bytes = fs.readFileSync(fullPath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
