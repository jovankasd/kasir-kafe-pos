# ADR-001: Next.js PWA dengan Supabase untuk POS kafe

## Status
Accepted

## Date
2026-12-12

## Context
Kafe kecil memakai tablet Android sebagai kasir tanpa printer struk. Owner membutuhkan dasbor keuangan dan analisis penjualan. Kebutuhan lengkap ada di PRD internal (tidak disertakan di repo). Kendala utama: tim operasional kecil, tanpa aplikasi native, dan kasir harus berganti shift cepat memakai PIN.

## Decision
- Frontend dan API: Next.js (App Router) sebagai PWA yang dipasang lewat "Add to Home Screen" di Chrome tablet.
- Backend: Supabase (Postgres, Auth, Storage). Aturan akses lewat RLS, operasi atomik lewat RPC (`supabase/migrations/0003_rpcs.sql`, `0005_perf_rpcs.sql`).
- Login kasir: tablet dipasangkan (device pairing) oleh Owner, lalu kasir masuk dengan PIN. Kredensial sesi PIN diturunkan di server memakai `PIN_AUTH_SECRET`.
- Validasi input memakai Zod; pengujian memakai Vitest.

## Alternatives Considered
Bagian ini hanya mencatat opsi yang wajar untuk konteks di atas; alasan penolakan belum tercatat di PRD dan perlu dikonfirmasi pemilik proyek.
- Aplikasi native Android: butuh distribusi dan pemeliharaan terpisah.
- Backend sendiri (server + Postgres terkelola): lebih banyak operasi infrastruktur untuk tim kecil.

## Consequences
- Satu codebase untuk tablet kasir dan dasbor Owner.
- Keamanan data bergantung pada kebenaran kebijakan RLS dan grants; perubahan skema harus lewat migrasi berurutan.
- `SUPABASE_SERVICE_ROLE_KEY` dan `PIN_AUTH_SECRET` hanya boleh ada di server dan tidak boleh di-commit.
- Mode offline penuh tidak termasuk dalam keputusan ini.
