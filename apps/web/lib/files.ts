import "server-only";
import { z } from "zod";
import { AppError } from "@medstore/contracts";
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, QUEUES, enqueue, fileKey, mimeMatches, storage, uuidv7 } from "@medstore/core";
import { one, sql, type Tx } from "@medstore/db";

export const PresignBody = z.object({ purpose: z.string(), mime: z.string(), size: z.number().int().positive() });

export async function createUpload(tx: Tx, tenantId: string, userId: string | null, body: z.infer<typeof PresignBody>, allowedPurposes: string[]) {
  if (!allowedPurposes.includes(body.purpose)) throw new AppError("VALIDATION", "Upload type not allowed", 400);
  const allowed = ALLOWED_MIME[body.purpose] ?? [];
  if (!allowed.includes(body.mime)) throw new AppError("VALIDATION", "This file type is not allowed here. Use a photo (JPG/PNG), PDF or Excel/CSV.", 400);
  if (body.size > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION", "File is larger than 10 MB", 400);
  const id = uuidv7();
  const key = fileKey(tenantId, body.purpose, id, body.mime);
  await tx.execute(
    sql`INSERT INTO files (id, tenant_id, storage_key, purpose, mime, size, created_by) VALUES (${id}, ${tenantId}, ${key}, ${body.purpose}, ${body.mime}, ${body.size}, ${userId})`,
  );
  return { fileId: id, uploadUrl: await storage.presignPut(key, body.mime, body.size, "private") };
}

/** After the browser uploads: confirm the object exists and its bytes match the declared type. */
export async function completeUpload(tx: Tx, tenantId: string, fileId: string) {
  const f = await one<{ storage_key: string; mime: string; purpose: string; uploaded: boolean }>(
    tx,
    sql`SELECT storage_key, mime, purpose, uploaded FROM files WHERE tenant_id = ${tenantId} AND id = ${fileId}`,
  );
  if (!f) throw new AppError("NOT_FOUND", "File not found", 404);
  if (f.uploaded) return { ok: true };
  if (!(await storage.exists(f.storage_key))) throw new AppError("VALIDATION", "Upload did not finish. Please try again.", 400);
  const buf = await storage.get(f.storage_key);
  if (!mimeMatches(f.mime, buf.subarray(0, 4096))) throw new AppError("VALIDATION", "The file content does not match its type", 400);
  await tx.execute(sql`UPDATE files SET uploaded = true, size = ${buf.length} WHERE id = ${fileId}`);
  if (f.mime.startsWith("image/") && f.purpose !== "bill") {
    await enqueue(QUEUES.imageProcess, { fileId, tenantId }).catch((e) => console.error("[files] enqueue image-process failed", e));
  }
  return { ok: true };
}

/** Short-lived signed URL for a file of this tenant, or null. */
export async function fileUrl(tx: Tx, tenantId: string, fileId: string | null | undefined, ttl = 3600) {
  if (!fileId) return null;
  const f = await one<{ storage_key: string }>(tx, sql`SELECT storage_key FROM files WHERE tenant_id = ${tenantId} AND id = ${fileId} AND uploaded`);
  return f ? storage.presignGet(f.storage_key, "private", ttl) : null;
}
