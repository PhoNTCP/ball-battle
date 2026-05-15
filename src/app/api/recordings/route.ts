import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing recording file." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const recordingsDir = path.join(process.cwd(), "recordings");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.+/g, ".");
  const fileName = safeName.endsWith(".mp4") ? safeName : `${safeName}.mp4`;
  const outputPath = path.join(recordingsDir, fileName);

  await mkdir(recordingsDir, { recursive: true });
  await writeFile(outputPath, buffer);

  return NextResponse.json({
    ok: true,
    fileName,
    path: path.relative(process.cwd(), outputPath).replace(/\\/g, "/")
  });
}
