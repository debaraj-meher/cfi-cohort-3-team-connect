import { NextResponse } from "next/server";
import { jsonError, requireAdmin } from "@/lib/auth/guards";
import { getRepository } from "@/lib/data";
import { parseStudentPdf, parseStudentText } from "@/lib/pdf/parser";
import { storeUploadedPdf } from "@/lib/storage/pdf-storage";

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  try {
    const contentType = req.headers.get("content-type") || "";
    const repo = getRepository();

    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        pastedText?: string;
        mode?: string;
        fileName?: string;
      };
      const text = body.pastedText?.trim() || "";
      if (!text) {
        return NextResponse.json(
          { error: "Please paste student introduction or roster text." },
          { status: 400 }
        );
      }
      const mode =
        body.mode === "structured_roster" || body.mode === "narrative_intro"
          ? body.mode
          : "auto";
      const result = await parseStudentText({
        text,
        fileName: body.fileName || "pasted-student-text.txt",
        mode,
        repo,
      });
      return NextResponse.json({ result });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const pastedText = String(formData.get("pastedText") || "").trim();
    const modeRaw = String(formData.get("mode") || "auto");
    const mode =
      modeRaw === "structured_roster" || modeRaw === "narrative_intro"
        ? modeRaw
        : "auto";

    if (pastedText && !(file instanceof File)) {
      const result = await parseStudentText({
        text: pastedText,
        mode,
        repo,
      });
      return NextResponse.json({ result });
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a PDF file or paste student introduction text." },
        { status: 400 }
      );
    }

    if (
      file.type &&
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        { error: "Only PDF files (.pdf) are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.byteLength === 0) {
      return NextResponse.json(
        { error: "Uploaded PDF file is empty." },
        { status: 400 }
      );
    }

    const storagePath = await storeUploadedPdf(file.name, buffer);
    const result = await parseStudentPdf({
      buffer,
      fileName: file.name,
      storagePath,
      mode,
      repo,
    });

    return NextResponse.json({ result });
  } catch (err) {
    return jsonError(err, 500);
  }
}
