export default function StaffLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-muted" />
          <div className="h-4 w-40 rounded-lg bg-muted/70" />
        </div>
        <div className="h-10 w-32 rounded-lg bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card h-28 p-5">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="mt-3 h-7 w-28 rounded bg-muted" />
            <div className="mt-2 h-3 w-16 rounded bg-muted/70" />
          </div>
        ))}
      </div>
      <div className="card h-72 p-5">
        <div className="h-5 w-40 rounded bg-muted" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 rounded-lg bg-muted/60" />
          ))}
        </div>
      </div>
    </div>
  );
}
