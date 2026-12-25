"use client";
import { useEffect, useState } from "react";

interface Toast {
  id: number;
  message: string;
  kind: "ok" | "error" | "info";
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as Omit<Toast, "id">;
      const id = ++n;
      setItems((xs) => [...xs.slice(-3), { id, ...d }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), d.kind === "error" ? 7000 : 3500);
    };
    window.addEventListener("ms-toast", on);
    return () => window.removeEventListener("ms-toast", on);
  }, []);
  return (
    <div className="no-print pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            t.kind === "error"
              ? "border-destructive bg-destructive text-white"
              : t.kind === "info"
                ? "border-border bg-[#003032] text-white"
                : "border-accent bg-accent text-[#003032]"
          }`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
