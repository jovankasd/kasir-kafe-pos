export default function PosLoading() {
  return (
    <main
      className="min-h-dvh bg-canvas p-4 flex flex-col gap-4"
      aria-busy="true"
      aria-label="Memuat layar kasir"
    >
      <div className="h-14 rounded-xl bg-surface border border-border-subtle animate-pulse" />
      <div className="flex-1 flex flex-col lg:flex-row gap-4">
        <div className="flex-1 lg:w-[62%] bg-surface border border-border-subtle rounded-xl p-5 space-y-4">
          <p className="text-sm font-medium text-text-secondary">
            Menyiapkan layar kasir dan daftar menu...
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-[104px] rounded-lg bg-subtle animate-pulse"
              />
            ))}
          </div>
        </div>
        <div className="hidden lg:block lg:w-[38%] bg-surface border border-border-subtle rounded-xl animate-pulse" />
      </div>
    </main>
  );
}
