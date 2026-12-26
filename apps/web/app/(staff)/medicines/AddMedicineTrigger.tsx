"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconPlus, IconX } from "@/components/icons";
import { MedicineForm } from "./MedicineForm";

export function AddMedicineTrigger({
  categories,
  defaultOpen = false,
  disabled = false,
}: {
  categories: string[];
  defaultOpen?: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen && !disabled);

  const close = () => {
    setOpen(false);
    if (defaultOpen) router.replace("/medicines");
  };

  if (disabled) {
    return (
      <a href="/billing" className="btn border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100">
        Subscribe to Add Medicine
      </a>
    );
  }

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <IconPlus className="h-4 w-4" />
        Add Medicine
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="fixed inset-0" onClick={close} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Medicine"
            className="card relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Add Medicine</h2>
                <p className="text-xs text-muted-foreground">Pick a category or create a new one right here.</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={close}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <MedicineForm categories={categories} compact onDone={close} onCancel={close} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
