# PT LABUHANRAYA PUTRA SEJATI — Aplikasi Operasional & Keuangan

Aplikasi web statis untuk mengelola **pencatatan keuangan** dan **jadwal keberangkatan travel mobil** PT Labuhanraya Putra Sejati. Dibuat murni dengan HTML, CSS, dan JavaScript — tanpa framework, tanpa build step, dan tanpa ketergantungan internet.

## Cara membuka

- **Cara tercepat:** klik dua kali `index.html` (berjalan langsung dari `file://`).
- Alternatif (disarankan untuk pengalaman terbaik): jalankan server lokal dari folder proyek, misalnya `npx serve .` atau `python -m http.server 8000`, lalu buka alamat yang ditampilkan.

Semua font dan ikon sudah tersedia secara lokal di dalam proyek.

## Fitur

### Dashboard
- Ringkasan 4 KPI: **Saldo Kas**, **Pemasukan**, **Pengeluaran**, dan **Laba Bersih** bulan berjalan beserta tren dibanding bulan sebelumnya dan sparkline.
- Grafik arus kas 3 atau 6 bulan (dapat diganti langsung).
- Daftar jadwal terdekat (klik untuk mengedit) dan 5 transaksi terakhir.
- Komposisi pengeluaran bulan berjalan.
- Tombol pintas **Catat Transaksi** dan **Tambah Keberangkatan** (form singkat: tanggal, nama sopir, nomor polisi, komisi).

### Jadwal Keberangkatan
- Tambah, edit, hapus, dan ubah status jadwal langsung dari tabel (`Menunggu`, `Berangkat`, `Selesai`, `Dibatalkan`).
- Statistik jadwal dan filter cepat berdasarkan status (chip), periode (`Hari Ini`, `Akan Datang`, `7 Hari ke Depan`, `Bulan Ini`, `Sudah Lewat`), serta pencarian rute, armada, nopol, driver, atau catatan.
- Preset armada otomatis mengisi nomor polisi dan kapasitas kursi (Toyota Hiace Premio/Commuter, Innova Zenix, Isuzu Elf Long, Avanza, Ertiga).
- Validasi kapasitas 1–40 kursi dan jumlah penumpang tidak boleh melebihi kapasitas.
- **Potensi pendapatan** dihitung otomatis dari `penumpang terdaftar × tarif per penumpang` sebagai proyeksi. Pendapatan aktual tetap dicatat manual di menu Keuangan.
- **Komisi** (nominal Rupiah) dapat diisi pada form jadwal maupun form singkat **Tambah Keberangkatan** di dashboard, lalu tampil di daftar Jadwal Terdekat dan tabel Jadwal Keberangkatan.
- **Tambah Keberangkatan** dari dashboard menyimpan jadwal dengan field tanggal, nama sopir, nomor polisi, dan komisi; armada/kapasitas terisi otomatis bila nomor polisi cocok dengan preset armada, sedangkan rute, jam, dan tarif dapat dilengkapi lewat menu Jadwal. Status otomatis `Selesai` untuk tanggal yang sudah lewat dan `Menunggu` untuk hari ini/mendatang.

### Keuangan
- Catat pemasukan dan pengeluaran (tanggal, nominal, keterangan, kategori, metode pembayaran), lengkap dengan edit dan hapus.
- **Hapus Semua Transaksi** melalui tombol `Hapus Semua` di kartu Riwayat Transaksi, dengan dialog konfirmasi yang menampilkan jumlah dan total transaksi.
- Filter berdasarkan kata kunci, jenis transaksi, kategori, dan bulan; total terfilter tampil otomatis.
- KPI, grafik arus kas, dan komposisi pengeluaran mengikuti bulan yang dipilih (termasuk opsi **Semua Bulan**).
- **Ekspor CSV** sesuai filter aktif (UTF-8 dengan BOM, pemisah `;`, aman untuk Excel Indonesia, kutip dan formula di-escape).

## Penyimpanan data

- Data disimpan di **localStorage browser** pada perangkat yang sama:
  - `lps_transactions_v1` — transaksi keuangan
  - `lps_schedules_v1` — jadwal keberangkatan
- Saat pertama kali dibuka (belum ada data tersimpan), aplikasi membuat **data contoh** untuk 6 bulan terakhir dan 12 jadwal (termasuk jadwal hari ini, mendatang, dan riwayat) yang tanggalnya mengikuti tanggal hari ini.
- Data contoh baru tersimpan permanen setelah ada perubahan pertama (tambah/edit/hapus/ubah status).
- Untuk mereset ke data contoh: buka DevTools browser → Console → jalankan `localStorage.removeItem('lps_transactions_v1'); localStorage.removeItem('lps_schedules_v1'); location.reload();`.
- Data tidak tersinkron antarperangkat/browser. Ekspor CSV secara berkala sebagai arsip.

## Struktur file

```
index.html            Markup aplikasi (dashboard, jadwal, keuangan, modal, sprite ikon SVG)
base.css              Token desain, tombol, sidebar, topbar, kartu KPI, kartu umum
style.css             Grafik, tabel, filter, jadwal, modal, toast, dan aturan responsif
script.js             Logika aplikasi: state, data contoh, render, validasi, CRUD, CSV
assets/fonts.css      Font Plus Jakarta Sans & DM Serif Display (data URI, siap file://)
assets/fonts/         File sumber font .woff2
assets/favicon.svg    Ikon situs
```

## Pintasan & perilaku UI

- `Esc` menutup modal teratas atau sidebar mobile; fokus dikembalikan ke tombol pemicu.
- `Tab` di dalam modal terperangkap pada kontrol modal (focus trap).
- Klik area gelap di luar modal menutup modal.
- Navigasi berbasis hash (`#dashboard`, `#jadwal`, `#keuangan`) sehingga view terakhir bertahan saat halaman dimuat ulang.
- Responsif hingga layar ponsel: sidebar menjadi laci geser, tabel berubah menjadi kartu bertumpuk.
