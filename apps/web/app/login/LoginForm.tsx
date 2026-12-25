"use client";
import { useState } from "react";
import { login } from "@/app/actions/auth";
import { useRun } from "@/lib/client";

export function LoginForm() {
  const { run, pending } = useRun();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setError(null);
        void run(() => login({ login: f.get("login"), password: f.get("password") }), {
          refresh: false,
          onError: (err) => setError(err.message),
          onOk: () => window.location.assign("/"),
        });
      }}
    >
      <label className="block">
        <span className="label">Mobile number or email</span>
        <input name="login" className="input" autoComplete="username" inputMode="text" required autoFocus />
      </label>
      <label className="block">
        <span className="label">Password</span>
        <input name="password" type="password" className="input" autoComplete="current-password" required />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <button className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}
