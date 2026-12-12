# Sistem Kasir Digital Kafe (Web POS PWA)

Aplikasi Point-of-Sale berbasis web (Progressive Web App) untuk kafe skala kecil dengan tablet Android kasir (tanpa printer struk) serta dasbor keuangan dan analisis penjualan untuk Owner.

## 1. Pengaturan Awal (Supabase & Environment)
1. Instal dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env.local` dan lengkapi nilainya dari **Supabase Dashboard -> Project Settings -> API**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `PIN_AUTH_SECRET` (buat string acak minimal 32 karakter)
   - `NEXT_PUBLIC_CAFE_NAME` (nama kafe Anda)
3. Jalankan skrip SQL berikut secara berurutan di **Supabase SQL Editor**:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_rls_and_storage.sql`
   3. `supabase/migrations/0003_rpcs.sql`
   4. `supabase/migrations/0004_api_grants.sql`
   5. `supabase/migrations/0005_perf_rpcs.sql`
   6. `supabase/seed.sql` (opsional, berisi kategori awal, grup varian, dan contoh menu dasar)
4. Buat akun **Owner pertama**:
   - Tambahkan user di **Supabase Authentication -> Users** (email dan kata sandi).
   - Salin `User UID` lalu jalankan di SQL Editor:
     ```sql
     INSERT INTO public.profiles (id, auth_email, full_name, role, is_active)
     VALUES ('<USER_UID>', '<EMAIL_OWNER>', 'Nama Owner', 'owner', true);
     ```

## 2. Aktivasi Tablet Android Kasir (PWA)
1. Buka URL aplikasi di browser **Google Chrome** pada tablet Android kafe.
2. Login di `/login` menggunakan akun **Owner**.
3. Buka menu **Pengaturan** (`/owner/settings`), isi label perangkat (misal `Tablet Kasir Utama`), lalu klik **Aktifkan Perangkat Ini**.
4. Keluar dari akun Owner (atau langsung buka `/pos/pin`).
5. Di Chrome tablet, tekan menu tiga titik -> **Tambahkan ke Layar Utama (Add to Home Screen)** agar berjalan layar penuh seperti aplikasi native.
6. Tambahkan akun **Kasir** beserta PIN 4 sampai 6 digit di menu **Staf & PIN** (`/admin/staff`).

## 3. Panduan Singkat Barista (15 Menit)
1. **Masuk Shift:** Buka aplikasi dari ikon Layar Utama -> ketuk nama sendiri -> masukkan PIN -> masukkan uang modal awal laci -> tekan **Buka Shift Sekarang**.
2. **Transaksi Cepat:** Ketuk menu (varian standar sudah terpilih otomatis) -> tekan **Bayar** -> pilih **Tunai** atau **QRIS** (ambil foto bukti transfer lewat kamera tablet).
3. **Antrean Seduhan:** Pesanan lunas masuk ke tab **Antrean Seduhan**; ketuk **Selesai Diseduh** setelah minuman diserahkan.
4. **Kas Keluar & Void:** Catat pembelian es/susu dari laci lewat tombol **Kas Keluar**. Bila salah input pesanan, batalkan lewat **Riwayat Shift -> Void** dengan mengisi alasan.
5. **Tutup Shift:** Saat pergantian shift atau tutup kafe, tekan **Tutup Shift**, hitung uang tunai fisik di laci, lalu sistem otomatis mencocokkan selisih dan mengembalikan layar ke halaman PIN.

## 4. Perintah Pengembangan & Pengujian
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
