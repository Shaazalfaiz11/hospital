import { NextResponse, type NextRequest } from "next/server";
import { MAX_UPLOAD_BYTES, isLocalStorage, storage, verifyLocal } from "@medstore/core";

export const runtime = "nodejs";

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  csv: "text/csv",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Development-only stand-in for R2 presigned URLs: HMAC-signed, expiring, key-scoped. */
export async function PUT(req: NextRequest) {
  if (!isLocalStorage()) return new NextResponse("Not found", { status: 404 });
  const q = req.nextUrl.searchParams;
  const key = q.get("key") ?? "";
  const exp = Number(q.get("exp"));
  const mime = q.get("mime") ?? "";
  const size = Number(q.get("size"));
  if (!verifyLocal("put", key, exp, q.get("sig") ?? "", `${mime}:${size}`)) return new NextResponse("Forbidden", { status: 403 });
  const body = Buffer.from(await req.arrayBuffer());
  if (body.length > Math.min(size, MAX_UPLOAD_BYTES)) return new NextResponse("Too large", { status: 413 });
  await storage.put(key, body, mime);
  return new NextResponse(null, { status: 200 });
}

export async function GET(req: NextRequest) {
  if (!isLocalStorage()) return new NextResponse("Not found", { status: 404 });
  const q = req.nextUrl.searchParams;
  const key = q.get("key") ?? "";
  if (!verifyLocal("get", key, Number(q.get("exp")), q.get("sig") ?? "")) return new NextResponse("Link expired", { status: 403 });
  try {
    const buf = await storage.get(key);
    const ext = key.split(".").pop() ?? "";
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "content-type": MIME_BY_EXT[ext] ?? "application/octet-stream",
        "content-disposition": "inline",
        "cache-control": "private, max-age=86400, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
