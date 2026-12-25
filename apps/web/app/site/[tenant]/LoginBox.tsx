"use client";
import { useState } from "react";
import { sendOtp, verifyOtp } from "./actions";
import { useRun } from "@/lib/client";

export function LoginBox({ slug, onDone }: { slug: string; onDone?: () => void }) {
  const { run, pending } = useRun();
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {!sent ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => sendOtp(slug, { mobile }), {
              refresh: false,
              onOk: (d) => {
                setSent(true);
                setDevCode(d.devCode);
              },
            });
          }}
        >
          <label className="block">
            <span className="label">Mobile number</span>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">+91</span>
              <input className="input" inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} required autoComplete="tel-national" />
            </div>
          </label>
          <label className="block">
            <span className="label">Your name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <button className="btn w-full border-transparent text-white" style={{ background: "var(--brand)" }} disabled={pending || mobile.length !== 10}>
            {pending ? "Sending…" : "Send OTP"}
          </button>
        </form>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => verifyOtp(slug, { mobile, code, name: name || undefined }), { success: "Verified", onOk: () => onDone?.() });
          }}
        >
          <p className="text-sm text-slate-600">
            Enter the 6-digit code sent to +91 {mobile}.{" "}
            <button type="button" className="underline" onClick={() => setSent(false)}>
              Change
            </button>
          </p>
          {devCode ? <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">Test mode (no SMS provider set up): your code is {devCode}</p> : null}
          <input className="input text-center text-lg tracking-[0.4em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" autoFocus required />
          <button className="btn w-full border-transparent text-white" style={{ background: "var(--brand)" }} disabled={pending || code.length !== 6}>
            {pending ? "Checking…" : "Verify"}
          </button>
        </form>
      )}
    </div>
  );
}
