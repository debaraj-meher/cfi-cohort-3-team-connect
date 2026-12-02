import { NextResponse } from "next/server";
import { MAX_PHOTO_BYTES, storeStudentPhoto } from "@/lib/storage/photo-storage";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("photo");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an image file to upload." },
        { status: 400 }
      );
    }

    if (file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Profile photo must be 2 MB or smaller." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const photoUrl = await storeStudentPhoto(buffer, file.type);

    return NextResponse.json({ photoUrl }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not upload profile photo.",
      },
      { status: 400 }
    );
  }
}
