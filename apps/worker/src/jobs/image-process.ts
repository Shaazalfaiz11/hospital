import sharp from "sharp";
import { mimeMatches, storage } from "@medstore/core/storage";
import { one, sql, withTenant } from "@medstore/db";

/**
 * Prescriptions, pharmacist photos, logos: validate real bytes, auto-rotate,
 * resize to crisp purpose-appropriate bounds, strip EXIF, and optimize compression.
 */
export async function imageProcess({ fileId, tenantId }: { fileId: string; tenantId: string }) {
  await withTenant(tenantId, async (tx) => {
    const f = await one<{ storage_key: string; mime: string; bucket: string; purpose: string }>(
      tx,
      sql`SELECT storage_key, mime, bucket, purpose FROM files WHERE id = ${fileId}`,
    );
    if (!f || !f.mime.startsWith("image/")) return;
    const bucket = f.bucket === "public" ? "public" : "private";
    const buf = await storage.get(f.storage_key, bucket);
    if (!mimeMatches(f.mime, buf)) {
      console.warn(`[image-process] ${fileId}: content does not match ${f.mime}; leaving unprocessed`);
      return;
    }
    const maxDim = f.purpose === "logo" ? 600 : f.purpose === "photo" ? 900 : 1800;
    const img = sharp(buf).rotate().resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true });
    const out =
      f.mime === "image/png"
        ? await img.png({ compressionLevel: 9, palette: true }).toBuffer()
        : f.mime === "image/webp"
          ? await img.webp({ quality: 82 }).toBuffer()
          : await img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    if (out.length < buf.length) {
      await storage.put(f.storage_key, out, f.mime, bucket);
      await tx.execute(sql`UPDATE files SET size = ${out.length}, uploaded = true WHERE id = ${fileId}`);
    } else {
      await tx.execute(sql`UPDATE files SET uploaded = true WHERE id = ${fileId}`);
    }
  });
}
