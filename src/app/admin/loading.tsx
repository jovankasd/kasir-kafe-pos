export default function AdminLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat halaman Admin">
      <div className="h-12 w-56 rounded-lg bg-subtle animate-pulse" />
      <div className="bg-surface border border-border-subtle rounded-xl p-6 space-y-3">
        <p className="text-sm font-medium text-text-secondary">
          Memuat data pengelolaan kafe...
        </p>
        <div className="h-14 rounded-lg bg-subtle animate-pulse" />
        <div className="h-14 rounded-lg bg-subtle animate-pulse" />
        <div className="h-14 rounded-lg bg-subtle animate-pulse" />
      </div>
    </div>
  );
}
