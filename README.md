# Kasir Kafe POS

Aplikasi Point-of-Sale berbasis web (PWA) untuk kafe skala kecil. Kasir memakai tablet Android tanpa printer struk, sedangkan Owner mendapat dasbor keuangan dan analisis penjualan.

## Fitur

- **Login PIN cepat**: tablet dipasangkan oleh Owner, kasir masuk dengan PIN 4-6 digit.
- **Transaksi**: varian standar terpilih otomatis, pembayaran tunai atau QRIS (foto bukti transfer dari kamera tablet).
- **Antrean seduhan**: pesanan lunas masuk antrean barista sampai ditandai selesai.
- **Shift & kas keluar**: buka/tutup shift dengan modal laci, pencatatan kas keluar, dan selisih kas otomatis.
- **Void**: pembatalan transaksi dengan alasan wajib dan jejak audit.
- **Admin**: kelola kategori, menu, grup varian, dan staf.
- **Owner**: dasbor, analisis penjualan, riwayat transaksi dan shift, ekspor CSV, serta audit bukti QRIS.

## Tech Stack

| Bagian | Teknologi |
|--------|-----------|
| Frontend & API | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Backend | Supabase (Postgres, Auth, Storage, RLS, RPC) |
| Validasi | Zod |
| Pengujian | Vitest |

Alasan pemilihan stack: [ADR-001](docs/decisions/0001-nextjs-supabase-pwa.md).

## Memulai

Prasyarat: Node.js 20+ dan proyek Supabase.

1. Instal dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env.local`, lalu isi nilainya (kunci API ada di **Supabase Dashboard → Project Settings → API**):

   | Variabel | Keterangan |
   |----------|------------|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci anon |
   | `SUPABASE_SERVICE_ROLE_KEY` | Kunci service role (hanya server, jangan dibagikan) |
   | `PIN_AUTH_SECRET` | String acak minimal 32 karakter untuk sesi PIN |
   | `NEXT_PUBLIC_CAFE_NAME` | Nama kafe di header POS dan manifest PWA |

3. Jalankan SQL berikut berurutan di **Supabase SQL Editor**:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_rls_and_storage.sql`
   3. `supabase/migrations/0003_rpcs.sql`
   4. `supabase/migrations/0004_api_grants.sql`
   5. `supabase/migrations/0005_perf_rpcs.sql`
   6. `supabase/seed.sql` (opsional: kategori, grup varian, dan contoh menu)
4. Buat akun **Owner pertama**: tambahkan user di **Authentication → Users**, salin `User UID`, lalu jalankan:
   ```sql
   INSERT INTO public.profiles (id, auth_email, full_name, role, is_active)
   VALUES ('<USER_UID>', '<EMAIL_OWNER>', 'Nama Owner', 'owner', true);
   ```
5. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```

## Perintah

| Perintah | Fungsi |
|----------|--------|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi |
| `npm start` | Jalankan hasil build |
| `npm run typecheck` | Pemeriksaan tipe TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Tes Vitest |

## Aktivasi Tablet Kasir

1. Buka URL aplikasi di **Google Chrome** pada tablet.
2. Login di `/login` sebagai Owner.
3. Buka `/owner/settings`, isi label perangkat (misalnya `Tablet Kasir Utama`), lalu klik **Aktifkan Perangkat Ini**.
4. Keluar dari akun Owner atau langsung buka `/pos/pin`.
5. Di Chrome, pilih menu tiga titik → **Tambahkan ke Layar Utama** agar berjalan layar penuh.
6. Tambahkan kasir beserta PIN di `/admin/staff`.

## Panduan Singkat Kasir

1. **Masuk shift**: ketuk nama, masukkan PIN, isi modal awal laci, tekan **Buka Shift Sekarang**.
2. **Transaksi**: ketuk menu → **Bayar** → pilih **Tunai** atau **QRIS** (foto bukti transfer).
3. **Antrean seduhan**: ketuk **Selesai Diseduh** setelah minuman diserahkan.
4. **Kas keluar & void**: catat pengeluaran laci lewat **Kas Keluar**; batalkan pesanan salah lewat **Riwayat Shift → Void** dengan alasan.
5. **Tutup shift**: tekan **Tutup Shift**, hitung uang fisik, dan sistem mencocokkan selisih.

## Struktur Proyek

```
src/
  app/          Halaman dan API route (admin, owner, pos, api)
  components/   Komponen UI (admin, owner, pos, shell)
  lib/          Auth, Supabase client, validasi, kalkulasi, format
supabase/       Migrasi SQL dan seed
docs/decisions/ Architecture Decision Records
```
