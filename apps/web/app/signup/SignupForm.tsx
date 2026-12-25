"use client";
import { useEffect, useState } from "react";
import { signup } from "@/app/actions/auth";
import { useRun } from "@/lib/client";

const STATES: [string, string][] = [
  ["09", "Uttar Pradesh"], ["07", "Delhi"], ["27", "Maharashtra"], ["29", "Karnataka"], ["33", "Tamil Nadu"], ["36", "Telangana"],
  ["37", "Andhra Pradesh"], ["24", "Gujarat"], ["08", "Rajasthan"], ["23", "Madhya Pradesh"], ["19", "West Bengal"], ["10", "Bihar"],
  ["06", "Haryana"], ["03", "Punjab"], ["32", "Kerala"], ["21", "Odisha"], ["20", "Jharkhand"], ["22", "Chhattisgarh"], ["05", "Uttarakhand"],
  ["18", "Assam"], ["02", "Himachal Pradesh"], ["01", "Jammu and Kashmir"], ["30", "Goa"],
];

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 30);

export function SignupForm({ siteRoot, appHost, pathMode }: { siteRoot: string; appHost?: string; pathMode?: boolean }) {
  const { run, pending } = useRun();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugState, setSlugState] = useState<{ checking: boolean; available?: boolean; reason?: string }>({ checking: false });
  const shownSlug = slugEdited ? slug : slugify(name);

  useEffect(() => {
    if (!shownSlug) {
      setSlugState({ checking: false });
      return;
    }
    const ac = new AbortController();
    setSlugState({ checking: true });
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/slug/check?slug=${encodeURIComponent(shownSlug)}`, { signal: ac.signal });
        const data = (await res.json()) as { available: boolean; reason?: string };
        if (!ac.signal.aborted) setSlugState({ checking: false, available: data.available, reason: data.reason });
      } catch {
        if (!ac.signal.aborted) setSlugState({ checking: false });
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [shownSlug]);

  return (
    <form
      className="grid grid-cols-2 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (slugState.available === false) {
          setError(slugState.reason ?? "Choose an available website address");
          return;
        }
        const f = Object.fromEntries(new FormData(e.currentTarget));
        setError(null);
        void run(() => signup({ ...f, slug: shownSlug }), { refresh: false, onError: (err) => setError(err.message), onOk: () => window.location.assign("/website") });
      }}
    >
      <label className="col-span-2 block">
        <span className="label">Pharmacy name</span>
        <input name="pharmacyName" className="input" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <label className="col-span-2 block">
        <span className="label">Personal website & QR link</span>
        <div className="flex items-center gap-1">
          {pathMode ? <span className="text-sm whitespace-nowrap text-slate-500">{appHost ?? siteRoot}/site/</span> : null}
          <input
            className="input"
            required
            pattern="[a-z0-9]([a-z0-9-]*[a-z0-9])?"
            minLength={3}
            maxLength={40}
            value={shownSlug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
          />
          {!pathMode ? <span className="text-sm whitespace-nowrap text-slate-500">.{siteRoot}</span> : null}
        </div>
        {shownSlug ? (
          <div className="mt-1 text-xs">
            {slugState.checking ? (
              <span className="text-slate-500">Checking availability…</span>
            ) : slugState.available === true ? (
              <span className="text-emerald-700">Available · your QR code will open {pathMode ? `${appHost ?? siteRoot}/site/${shownSlug}` : `${shownSlug}.${siteRoot}`}</span>
            ) : slugState.available === false ? (
              <span className="text-red-700">{slugState.reason ?? "Not available"}</span>
            ) : (
              <span className="text-slate-500">Your customer website & QR code are created automatically.</span>
            )}
          </div>
        ) : (
          <div className="mt-1 text-xs text-slate-500">Your customer website & QR code are created automatically.</div>
        )}
      </label>
      <label className="block">
        <span className="label">Your name</span>
        <input name="ownerName" className="input" required minLength={2} />
      </label>
      <label className="block">
        <span className="label">Mobile number</span>
        <input name="mobile" className="input" required pattern="[6-9][0-9]{9}" inputMode="numeric" maxLength={10} />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <input name="password" type="password" className="input" required minLength={8} autoComplete="new-password" />
      </label>
      <label className="block">
        <span className="label">Owner PIN (4–6 digits)</span>
        <input name="ownerPin" type="password" className="input" required pattern="[0-9]{4,6}" inputMode="numeric" maxLength={6} />
      </label>
      <label className="block">
        <span className="label">State</span>
        <select name="stateCode" className="input" defaultValue="09">
          {STATES.map(([code, n]) => (
            <option key={code} value={code}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">PIN code</span>
        <input name="pincode" className="input" pattern="[0-9]{6}" inputMode="numeric" maxLength={6} />
      </label>
      <label className="col-span-2 block">
        <span className="label">Store address</span>
        <input name="address" className="input" maxLength={300} />
      </label>
      <p className="col-span-2 text-xs text-slate-500">The owner PIN approves discounts, cancellations and large stock corrections at the counter.</p>
      {error ? (
        <p role="alert" className="col-span-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <button className="btn btn-primary col-span-2" disabled={pending}>
        {pending ? "Creating…" : "Create pharmacy"}
      </button>
    </form>
  );
}
