"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { updateSlugAction } from "@/app/actions/misc";
import { IconCopy, IconDownload, IconPrinter, IconShare } from "@/components/icons";
import { toast, useRun } from "@/lib/client";

interface BranchItem {
  id: string;
  code: string;
  name: string;
  url: string;
}

interface Props {
  tenantName: string;
  slug: string;
  siteRoot: string;
  url: string;
  logoVersion?: string;
  branches: BranchItem[];
}

export function QrShareCard({ tenantName, slug, siteRoot, url, logoVersion = "none", branches }: Props) {
  const { run, pending } = useRun();
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [nextSlug, setNextSlug] = useState(slug);
  const [check, setCheck] = useState<{ checking: boolean; available?: boolean; reason?: string }>({ checking: false });
  const isLocal = siteRoot.includes("localhost") || siteRoot.startsWith("127.0.0.1");

  useEffect(() => {
    setNextSlug(slug);
  }, [slug]);

  useEffect(() => {
    if (!editing) return;
    const clean = nextSlug.trim().toLowerCase();
    if (!clean || clean === slug) {
      setCheck({ checking: false });
      return;
    }
    const ac = new AbortController();
    setCheck({ checking: true });
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug/check?slug=${encodeURIComponent(clean)}`, { signal: ac.signal });
        const data = (await res.json()) as { available: boolean; reason?: string };
        if (!ac.signal.aborted) setCheck({ checking: false, available: data.available, reason: data.reason });
      } catch {
        if (!ac.signal.aborted) setCheck({ checking: false });
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [editing, nextSlug, slug]);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      toast("Website link copied");
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    } catch {
      toast("Could not copy automatically — please copy the link manually", "error");
    }
  };

  const version = `${slug}-${logoVersion}`;
  const whatsappShare = `https://wa.me/?text=${encodeURIComponent(`Order medicines online from ${tenantName}: ${url}`)}`;
  const qrImg = `/api/qr?format=svg&v=${encodeURIComponent(version)}`;

  const downloadPng = async (branchCode?: string) => {
    try {
      const svgUrl = `/api/qr?format=svg${branchCode ? `&branch=${encodeURIComponent(branchCode)}` : ""}&v=${encodeURIComponent(version)}`;
      const res = await fetch(svgUrl);
      const svgText = await res.text();
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const objUrl = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not render QR image"));
        img.src = objUrl;
      });
      const size = 1500;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const c = canvas.getContext("2d");
      if (!c) throw new Error("Canvas unavailable");
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, size, size);
      c.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(objUrl);
      const a = document.createElement("a");
      a.download = `${slug}${branchCode ? "-" + branchCode : ""}-qr.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    } catch {
      window.location.href = `/api/qr?size=1500&download=1${branchCode ? `&branch=${encodeURIComponent(branchCode)}` : ""}&v=${encodeURIComponent(version)}`;
    }
  };

  return (
    <div className="space-y-4 p-4">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrImg}
          alt={`QR code linking to ${url}`}
          className="mx-auto w-56 rounded-xl border border-border bg-white p-3 shadow-xs"
        />
        <div className="mt-3 rounded-lg border border-border bg-muted px-3 py-2 text-xs font-medium break-all text-foreground">
          {url}
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => void copy(url, "main")}>
            <IconCopy className="h-3.5 w-3.5" />
            {copied === "main" ? "Copied ✓" : "Copy link"}
          </button>
          <a className="btn btn-sm" href={whatsappShare} target="_blank" rel="noreferrer">
            <IconShare className="h-3.5 w-3.5" />
            WhatsApp
          </a>
        </div>

        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-sm" onClick={() => void downloadPng()}>
            <IconDownload className="h-3.5 w-3.5" />
            PNG
          </button>
          <a className="btn btn-sm" href={`/api/qr?format=svg&download=1&v=${encodeURIComponent(version)}`}>
            <IconDownload className="h-3.5 w-3.5" />
            SVG
          </a>
          <Link className="btn btn-primary btn-sm" href="/print/poster" target="_blank">
            <IconPrinter className="h-3.5 w-3.5" />
            Print poster
          </Link>
        </div>
      </div>

      {isLocal ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          You are on localhost. This link opens on this computer; once deployed on your domain, customers can scan the QR directly from any phone.
        </p>
      ) : null}

      <div className="border-t border-slate-100 pt-3">
        {!editing ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">Custom link: <b className="text-slate-700">{slug}</b></span>
            <button type="button" className="link font-medium" onClick={() => setEditing(true)}>
              Change link
            </button>
          </div>
        ) : (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = nextSlug.trim().toLowerCase();
              if (!clean || clean === slug) {
                setEditing(false);
                return;
              }
              if (check.available === false) {
                toast(check.reason ?? "Choose an available website link", "error");
                return;
              }
              void run(() => updateSlugAction(clean), {
                success: "Website link & QR updated",
                onOk: () => setEditing(false),
              });
            }}
          >
            <label className="block">
              <span className="label">Personal website link</span>
              <div className="flex items-center gap-1">
                <input
                  className="input text-xs"
                  required
                  minLength={3}
                  maxLength={40}
                  pattern="[a-z0-9]([a-z0-9-]*[a-z0-9])?"
                  value={nextSlug}
                  onChange={(e) => setNextSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                />
                <span className="text-xs whitespace-nowrap text-slate-500">.{siteRoot}</span>
              </div>
            </label>
            {nextSlug.trim().toLowerCase() !== slug ? (
              <div className="text-xs">
                {check.checking ? (
                  <span className="text-slate-500">Checking availability…</span>
                ) : check.available === true ? (
                  <span className="text-emerald-700">Available</span>
                ) : check.available === false ? (
                  <span className="text-red-700">{check.reason ?? "Not available"}</span>
                ) : null}
              </div>
            ) : null}
            <p className="text-[11px] text-amber-700">
              Note: changing this address stops previously printed QR posters from working. Re-print after saving.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setNextSlug(slug);
                  setEditing(false);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={pending || check.checking || (nextSlug.trim().toLowerCase() !== slug && check.available === false)}
              >
                {pending ? "Saving…" : "Update link"}
              </button>
            </div>
          </form>
        )}
      </div>

      {branches.length > 1 ? (
        <div className="border-t border-slate-100 pt-3 text-left text-xs">
          <div className="mb-2 font-semibold text-slate-700">Branch QR codes</div>
          <div className="space-y-2">
            {branches.map((b) => (
              <div key={b.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                <div className="font-medium text-slate-800">{b.name}</div>
                <div className="mt-0.5 truncate text-slate-500">{b.url}</div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button type="button" className="link" onClick={() => void copy(b.url, b.id)}>
                    {copied === b.id ? "Copied ✓" : "Copy"}
                  </button>
                  <button type="button" className="link" onClick={() => void downloadPng(b.code)}>
                    PNG
                  </button>
                  <a className="link" href={`/api/qr?format=svg&download=1&branch=${encodeURIComponent(b.code)}&v=${encodeURIComponent(version)}`}>
                    SVG
                  </a>
                  <Link className="link" href={`/print/poster?branch=${encodeURIComponent(b.code)}`} target="_blank">
                    Poster
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
