export default function StoreLoading() {
  return (
    <div className="animate-pulse">
      <div className="store-hero-gradient py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-4 lg:col-span-7">
            <div className="h-6 w-52 rounded-full bg-white/20" />
            <div className="h-12 w-full max-w-xl rounded-xl bg-white/25" />
            <div className="h-5 w-full max-w-md rounded-lg bg-white/20" />
            <div className="h-14 w-full max-w-xl rounded-full bg-white/90" />
          </div>
          <div className="flex justify-center lg:col-span-5">
            <div className="h-72 w-full max-w-md rounded-3xl bg-white/90" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-44 rounded-3xl bg-slate-200/70" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      </div>
    </div>
  );
}
