"use client";

export default function StoreError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto my-16 max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">Unable to load page</h2>
      <p className="mt-2 text-sm text-slate-500">Please check your internet connection and try again.</p>
      <button
        type="button"
        onClick={reset}
        className="store-brand-bg mt-5 rounded-full px-6 py-2.5 text-sm font-semibold text-white transition"
      >
        Retry
      </button>
    </div>
  );
}
