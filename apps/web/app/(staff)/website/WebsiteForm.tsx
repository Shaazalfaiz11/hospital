"use client";
import { useEffect, useRef, useState } from "react";
import { saveWebsiteAction } from "@/app/actions/misc";
import { toast, uploadFile, useRun } from "@/lib/client";

interface Values {
  tenantName: string;
  tagline: string | null;
  about: string | null;
  hours: string | null;
  phone: string | null;
  whatsapp: string | null;
  mapUrl: string | null;
  googleReviewUrl: string | null;
  primaryColor: string;
  hasLogo: boolean;
  logoUrl: string | null;
  onlineOrdersEnabled: boolean;
  deliveryPincodes: string;
  autoCancelMinutes: number;
  fewLeftPacks: number;
}

const COLOR_PRESETS = [
  { hex: "#067a3e", name: "Pharmacy Green" },
  { hex: "#24aeb1", name: "Medical Teal" },
  { hex: "#0f766e", name: "Deep Pine" },
  { hex: "#1d4ed8", name: "Trust Blue" },
  { hex: "#dc2626", name: "Coral Red" },
];

export function WebsiteForm({ initial }: { initial: Values }) {
  const { run, pending } = useRun();
  const [logo, setLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [color, setColor] = useState(initial.primaryColor);
  const [tagline, setTagline] = useState(initial.tagline ?? "");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!logo) {
      setLogoPreview(null);
      return;
    }
    const obj = URL.createObjectURL(logo);
    setLogoPreview(obj);
    return () => URL.revokeObjectURL(obj);
  }, [logo]);

  const shownLogo = removeLogo ? null : logoPreview ?? initial.logoUrl;

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        setBusy(true);
        try {
          const logoFileId = !removeLogo && logo ? await uploadFile(logo, "logo") : null;
          await run(() => saveWebsiteAction({ ...f, primaryColor: color, logoFileId, removeLogo, onlineOrdersEnabled: f.onlineOrdersEnabled === "on" }), {
            success: "Website updated — refresh your storefront to see changes",
            onOk: () => {
              setLogo(null);
              setRemoveLogo(false);
              if (fileRef.current) fileRef.current.value = "";
            },
          });
        } catch (err) {
          toast((err as Error).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      {/* Live Header Preview with instant Change/Delete Logo buttons right at the top */}
      <div className="mb-1 overflow-hidden rounded-xl border border-border sm:col-span-2">
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-white px-4 py-3 text-sm">
          {shownLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shownLogo} alt={initial.tenantName} className="h-10 w-10 rounded-lg border border-slate-200 bg-white object-contain p-0.5" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg font-bold text-white" style={{ background: color }}>
              {initial.tenantName[0]}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-slate-900">{initial.tenantName}</div>
            <div className="text-[11px] text-slate-500">
              {logo ? `Ready to save: ${logo.name}` : removeLogo ? "Logo will be removed when you click Save" : "Live storefront preview"}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                if (!picked) return;
                setLogo(picked);
                setRemoveLogo(false);
              }}
            />
            <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              {shownLogo ? "Change logo" : "Upload logo"}
            </button>
            {shownLogo ? (
              <button
                type="button"
                className="btn btn-sm text-destructive"
                onClick={() => {
                  setLogo(null);
                  setRemoveLogo(true);
                  if (fileRef.current) fileRef.current.value = "";
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
        </div>
        <div className="px-4 py-3 text-white transition-colors" style={{ background: color }}>
          <div className="text-sm font-bold">{initial.tenantName}</div>
          <div className="text-xs opacity-90">{tagline || "Order medicines online. Pick up at the store or get them delivered."}</div>
        </div>
      </div>

      {/* Brand colour + one-click presets */}
      <div className="sm:col-span-2">
        <span className="label">Brand colour</span>
        <div className="flex flex-wrap items-center gap-2">
          <input name="primaryColor" type="color" className="input h-9 w-16 p-1" value={color} onChange={(e) => setColor(e.target.value)} />
          <span className="mr-2 font-mono text-xs text-muted-foreground">{color.toUpperCase()}</span>
          {COLOR_PRESETS.map((p) => (
            <button
              key={p.hex}
              type="button"
              title={p.name}
              onClick={() => setColor(p.hex)}
              className={`h-7 w-7 rounded-full border border-black/10 transition hover:scale-110 ${
                color.toLowerCase() === p.hex ? "ring-2 ring-accent ring-offset-2 ring-offset-card" : ""
              }`}
              style={{ backgroundColor: p.hex }}
            />
          ))}
        </div>
      </div>

      <label className="block sm:col-span-2">
        <span className="label">Tagline</span>
        <input name="tagline" className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Your neighbourhood pharmacy since 1998" />
      </label>
      <label className="block sm:col-span-2">
        <span className="label">About the store</span>
        <textarea name="about" className="input h-24" defaultValue={initial.about ?? ""} />
      </label>
      <label className="block">
        <span className="label">Opening hours</span>
        <input name="hours" className="input" defaultValue={initial.hours ?? ""} placeholder="8 am – 11 pm, all days" />
      </label>
      <label className="block">
        <span className="label">Google Maps link</span>
        <input name="mapUrl" className="input" defaultValue={initial.mapUrl ?? ""} type="url" placeholder="https://maps.google.com/..." />
      </label>
      <label className="block sm:col-span-2">
        <span className="label">Google Review link (shows review popup &amp; slide on customer website)</span>
        <input
          name="googleReviewUrl"
          className="input"
          defaultValue={initial.googleReviewUrl ?? ""}
          type="url"
          placeholder="https://g.page/r/xxxx/review (leave empty to use Google Maps link above)"
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          Paste your Google Business review link so customers can tap stars on your website and leave a review on Google.
        </span>
      </label>
      <label className="block">
        <span className="label">Phone</span>
        <input name="phone" className="input" defaultValue={initial.phone ?? ""} />
      </label>
      <label className="block">
        <span className="label">WhatsApp</span>
        <input name="whatsapp" className="input" defaultValue={initial.whatsapp ?? ""} />
      </label>

      <div className="mt-2 border-t border-border pt-3 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input name="onlineOrdersEnabled" type="checkbox" defaultChecked={initial.onlineOrdersEnabled} className="h-4 w-4 accent-[#c9f15a]" /> Take online orders on the website
        </label>
      </div>
      <label className="block sm:col-span-2">
        <span className="label">Delivery PIN codes (leave empty for pickup only)</span>
        <input name="deliveryPincodes" className="input" defaultValue={initial.deliveryPincodes} placeholder="226001, 226010" />
      </label>
      <label className="block">
        <span className="label">Auto-cancel orders not accepted within (minutes)</span>
        <input name="autoCancelMinutes" type="number" min={15} className="input" defaultValue={initial.autoCancelMinutes} />
      </label>
      <label className="block">
        <span className="label">Show “few left” at or below (packs)</span>
        <input name="fewLeftPacks" type="number" min={0} className="input" defaultValue={initial.fewLeftPacks} />
      </label>
      <div className="flex items-center justify-end gap-2 sm:col-span-2">
        <button className="btn btn-primary" disabled={busy || pending}>
          {busy ? "Saving…" : "Save website changes"}
        </button>
      </div>
    </form>
  );
}
