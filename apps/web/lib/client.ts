"use client";
import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";
import type { ActionResult } from "./actions";

export function toast(message: string, kind: "ok" | "error" | "info" = "ok") {
  window.dispatchEvent(new CustomEvent("ms-toast", { detail: { message, kind } }));
}

/** Runs a server action, shows its error as a toast and refreshes server data on success. */
export function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = useCallback(
    <T>(call: () => Promise<ActionResult<T>>, opts: { success?: string; refresh?: boolean; onOk?: (d: T) => void; onError?: (e: { code: string; message: string; details?: Record<string, unknown> }) => void } = {}) =>
      new Promise<T | null>((resolve) =>
        start(async () => {
          try {
            const r = await call();
            if (r.ok) {
              if (opts.success) toast(opts.success);
              opts.onOk?.(r.data);
              if (opts.refresh !== false) router.refresh();
              resolve(r.data);
            } else {
              if (opts.onError) opts.onError(r.error);
              else toast(r.error.message, "error");
              resolve(null);
            }
          } catch {
            toast("Network problem. Check the connection and try again.", "error");
            resolve(null);
          }
        }),
      ),
    [router],
  );
  return { run, pending };
}

/** JSON fetch for route handlers; throws Error(message) on failure. */
export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message ?? `Request failed (${res.status})`);
  return body as T;
}

/** Uploads a file through a presigned URL. Returns the file id. */
export async function uploadFile(file: File, purpose: string, presignUrl = "/api/files/presign"): Promise<string> {
  const { fileId, uploadUrl } = await getJson<{ fileId: string; uploadUrl: string }>(presignUrl, {
    method: "POST",
    body: JSON.stringify({ purpose, mime: file.type || "application/octet-stream", size: file.size }),
  });
  const put = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "content-type": file.type } });
  if (!put.ok) throw new Error("Upload failed. Please try again.");
  await getJson(`${presignUrl}/complete`, { method: "POST", body: JSON.stringify({ fileId }) });
  return fileId;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
