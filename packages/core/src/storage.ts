import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "./config";
import { hmac, safeEqual } from "./crypto";

export type Bucket = "private" | "public";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const PRESIGN_TTL_SECONDS = 300;

export const ALLOWED_MIME: Record<string, string[]> = {
  rx: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  bill: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "text/csv",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  licence: ["image/jpeg", "image/png", "application/pdf"],
  photo: ["image/jpeg", "image/png", "image/webp"],
  logo: ["image/jpeg", "image/png", "image/webp"],
  import: ["text/csv", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
};

/** Checks the leading bytes against the declared MIME type. */
export function mimeMatches(mime: string, head: Buffer): boolean {
  const hex = head.subarray(0, 8).toString("hex");
  switch (mime) {
    case "image/jpeg":
      return hex.startsWith("ffd8ff");
    case "image/png":
      return hex.startsWith("89504e47");
    case "image/webp":
      return head.subarray(0, 4).toString() === "RIFF" && head.subarray(8, 12).toString() === "WEBP";
    case "application/pdf":
      return head.subarray(0, 5).toString() === "%PDF-";
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      return hex.startsWith("504b0304");
    case "application/vnd.ms-excel":
      return hex.startsWith("d0cf11e0") || hex.startsWith("504b0304") || !head.includes(0);
    case "text/csv":
      return !head.subarray(0, 512).includes(0);
    default:
      return false;
  }
}

export interface StorageDriver {
  presignPut(key: string, mime: string, size: number, bucket: Bucket): Promise<string>;
  presignGet(key: string, bucket: Bucket, ttlSeconds?: number): Promise<string>;
  put(key: string, body: Buffer, mime: string, bucket?: Bucket): Promise<void>;
  get(key: string, bucket?: Bucket): Promise<Buffer>;
  exists(key: string, bucket?: Bucket): Promise<boolean>;
}

// ------------------------------------------------------------------ local disk (dev)
function localRoot() {
  const dir = process.env.LOCAL_STORAGE_DIR ?? ".data/uploads";
  return path.isAbsolute(dir) ? dir : path.resolve(config.repoRoot(), dir);
}

export function localPath(key: string): string {
  if (!/^[\w\-/.]+$/.test(key) || key.includes("..")) throw new Error("Invalid storage key");
  const root = localRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root)) throw new Error("Invalid storage key");
  return full;
}

export function signLocal(op: "put" | "get", key: string, exp: number, extra = "") {
  return hmac(`${op}:${key}:${exp}:${extra}`);
}

export function verifyLocal(op: "put" | "get", key: string, exp: number, sig: string, extra = "") {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  return safeEqual(signLocal(op, key, exp, extra), sig);
}

const localDriver: StorageDriver = {
  async presignPut(key, mime, size) {
    const exp = Math.floor(Date.now() / 1000) + PRESIGN_TTL_SECONDS;
    const extra = `${mime}:${size}`;
    const q = new URLSearchParams({ key, exp: String(exp), mime, size: String(size), sig: signLocal("put", key, exp, extra) });
    return `/api/files/local?${q}`;
  },
  async presignGet(key, _bucket, ttl = PRESIGN_TTL_SECONDS) {
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const q = new URLSearchParams({ key, exp: String(exp), sig: signLocal("get", key, exp) });
    return `/api/files/local?${q}`;
  },
  async put(key, body) {
    const p = localPath(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  },
  async get(key) {
    return readFile(localPath(key));
  },
  async exists(key) {
    try {
      await stat(localPath(key));
      return true;
    } catch {
      return false;
    }
  },
};

// ------------------------------------------------------------------ Cloudflare R2
let s3: S3Client | null = null;
function r2() {
  if (!s3) {
    s3 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
    });
  }
  return s3;
}
const bucketName = (b: Bucket = "private") => (b === "public" ? process.env.R2_BUCKET_PUBLIC! : process.env.R2_BUCKET_PRIVATE!);

const r2Driver: StorageDriver = {
  presignPut: (key, mime, size, bucket) =>
    getSignedUrl(r2(), new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, ContentType: mime, ContentLength: size }), {
      expiresIn: PRESIGN_TTL_SECONDS,
    }),
  presignGet: (key, bucket, ttl = PRESIGN_TTL_SECONDS) =>
    getSignedUrl(r2(), new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }), { expiresIn: ttl }),
  async put(key, body, mime, bucket) {
    await r2().send(new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, Body: body, ContentType: mime }));
  },
  async get(key, bucket) {
    const r = await r2().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  },
  async exists(key, bucket) {
    try {
      await r2().send(new HeadObjectCommand({ Bucket: bucketName(bucket), Key: key }));
      return true;
    } catch {
      return false;
    }
  },
};

export const storage: StorageDriver = process.env.STORAGE_DRIVER === "r2" ? r2Driver : localDriver;
export const isLocalStorage = () => process.env.STORAGE_DRIVER !== "r2";

export function fileKey(tenantId: string, purpose: string, id: string, mime: string) {
  const ext =
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf",
      "text/csv": "csv",
      "application/vnd.ms-excel": "xls",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    }[mime] ?? "bin";
  return `t/${tenantId}/${purpose}/${id}.${ext}`;
}
