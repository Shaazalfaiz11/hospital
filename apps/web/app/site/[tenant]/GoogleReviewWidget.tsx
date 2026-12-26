"use client";
import { useEffect, useState } from "react";

const SLIDES = [
  {
    title: "Genuine Medicines & Clear Expiry",
    text: "Help neighbours trust your pharmacy — share a quick review about authentic medicines & proper billing.",
    tag: "Verified Quality",
  },
  {
    title: "Registered Pharmacist Guidance",
    text: "Did our pharmacist answer your questions clearly? Your Google review helps other families find safe care.",
    tag: "Expert Care",
  },
  {
    title: "Fast Pickup & Local Support",
    text: "Took less than a minute to pick up or order on WhatsApp? Rate your experience on Google.",
    tag: "Community Trust",
  },
];

function GoogleGIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function StarRow({
  value,
  onSelect,
  size = "h-6 w-6",
}: {
  value: number;
  onSelect: (star: number) => void;
  size?: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="inline-flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`Rate ${star} star${star === 1 ? "" : "s"} on Google`}
          onMouseEnter={() => setHover(star)}
          onClick={() => onSelect(star)}
          className="cursor-pointer transition hover:scale-110 focus:outline-none"
        >
          <svg
            viewBox="0 0 24 24"
            className={`${size} ${star <= shown ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}`}
          >
            <path d="M12 2.25l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.14l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

export function GoogleReviewWidget({
  slug,
  storeName,
  reviewUrl,
}: {
  slug: string;
  storeName: string;
  reviewUrl: string;
}) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stars, setStars] = useState(5);
  const [popupOpen, setPopupOpen] = useState(false);

  // Auto-advance review slide carousel every 4.5s
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 4500);
    return () => clearInterval(id);
  }, [paused]);

  // Show floating review popup once per session after 4s
  useEffect(() => {
    const key = `ms-review-dismissed-${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {}
    const timer = setTimeout(() => setPopupOpen(true), 4000);
    return () => clearTimeout(timer);
  }, [slug]);

  const dismissPopup = () => {
    setPopupOpen(false);
    try {
      sessionStorage.setItem(`ms-review-dismissed-${slug}`, "1");
    } catch {}
  };

  const openGoogleReview = (selected?: number) => {
    if (selected) setStars(selected);
    window.open(reviewUrl, "_blank", "noopener,noreferrer");
    dismissPopup();
  };

  const current = SLIDES[slide];

  return (
    <>
      {/* REVIEW SLIDE SECTION */}
      <section
        id="reviews"
        className="border-t border-slate-200/70 bg-white py-14 sm:py-16"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 p-6 shadow-sm sm:p-9 lg:grid-cols-12">
            {/* Left: Google Review CTA */}
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs">
                <GoogleGIcon className="h-4 w-4" />
                Google Reviews
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Rate Your Visit to {storeName}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                Your feedback helps families in your area discover a licensed, trustworthy pharmacy. Tap a star to open our Google review page.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-4">
                <StarRow value={stars} onSelect={openGoogleReview} size="h-8 w-8" />
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={dismissPopup}
                  className="store-brand-bg inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                >
                  <GoogleGIcon className="h-4 w-4 rounded-full bg-white p-0.5" />
                  Write a Google Review →
                </a>
              </div>
            </div>

            {/* Right: Sliding Review Prompt Carousel */}
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <span className="store-brand-soft-bg store-brand-text rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide">
                    {current.tag}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                    >
                      ›
                    </button>
                  </div>
                </div>

                <div className="mt-4 min-h-[104px]">
                  <div className="mb-2 flex items-center gap-0.5 text-amber-400">
                    {"★★★★★"}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{current.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{current.text}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-1.5">
                    {SLIDES.map((s, idx) => (
                      <button
                        key={s.tag}
                        type="button"
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setSlide(idx)}
                        className={`h-2 rounded-full transition-all ${idx === slide ? "store-brand-bg w-6" : "w-2 bg-slate-300 hover:bg-slate-400"}`}
                      />
                    ))}
                  </div>
                  <a
                    href={reviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="store-brand-text text-xs font-bold hover:underline"
                  >
                    Open on Google Maps →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FLOATING GOOGLE REVIEW POPUP */}
      {popupOpen ? (
        <div
          role="dialog"
          aria-label={`Review ${storeName} on Google`}
          className="fixed right-4 bottom-4 z-50 w-[calc(100%-2rem)] max-w-xs rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:right-6 sm:bottom-6"
        >
          <button
            type="button"
            aria-label="Dismiss review prompt"
            onClick={dismissPopup}
            className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
          <div className="flex items-center gap-2.5 pr-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
              <GoogleGIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-slate-900">Review {storeName}</div>
              <div className="text-[11px] text-slate-500">Share your experience on Google</div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <StarRow value={stars} onSelect={openGoogleReview} size="h-6 w-6" />
          </div>
          <a
            href={reviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={dismissPopup}
            className="store-brand-bg mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white transition hover:opacity-95"
          >
            Rate us on Google →
          </a>
        </div>
      ) : null}
    </>
  );
}
