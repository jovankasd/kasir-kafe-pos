export default function OwnerLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat halaman Owner">
      <div className="h-12 w-64 rounded-lg bg-subtle animate-pulse" />
      <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
        <p className="text-sm font-medium text-text-secondary">
          Memuat data laporan Owner...
        </p>
        <div className="h-10 w-48 rounded-lg bg-subtle animate-pulse" />
        <div className="h-20 rounded-lg bg-subtle animate-pulse" />
      </div>
      <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
        <div className="h-6 w-56 rounded bg-subtle animate-pulse" />
        <div className="h-28 rounded-lg bg-subtle animate-pulse" />
      </div>
    </div>
  );
}
