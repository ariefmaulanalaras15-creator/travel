# PT LABUHANRAYA PUTRA SEJATI — Aplikasi Operasional & Keuangan

Aplikasi web statis untuk mengelola **pencatatan keuangan** dan **jadwal keberangkatan travel mobil** PT Labuhanraya Putra Sejati. Dibuat murni dengan HTML, CSS, dan JavaScript — tanpa framework, tanpa build step, dan tanpa ketergantungan internet.

## Cara membuka

- **Cara tercepat:** klik dua kali `index.html` (berjalan langsung dari `file://`).
- Alternatif (disarankan untuk pengalaman terbaik): jalankan server lokal dari folder proyek, misalnya `npx serve .` atau `python -m http.server 8000`, lalu buka alamat yang ditampilkan.

Semua font dan ikon sudah tersedia secara lokal di dalam proyek.

## Fitur

### Dashboard
- Ringkasan 4 KPI: **Saldo Kas**, **Pemasukan**, **Pengeluaran**, dan **Laba Bersih** bulan berjalan beserta tren dibanding bulan sebelumnya dan sparkline.
- Grafik **arus kas harian** 1 minggu atau 1 bulan (7 atau 30 hari terakhir; dapat diganti langsung; batang per hari).
- Daftar **Jadwal Keberangkatan** (klik untuk mengedit) dan 5 transaksi terakhir.
- Rincian pengeluaran bulan berjalan (dikelompokkan dari keterangan transaksi).
- Tombol pintas **Catat Transaksi** dan **Tambah Keberangkatan** (membuka form jadwal yang sama dengan menu Jadwal Keberangkatan).
- Daftar **Jadwal Keberangkatan** menampilkan seluruh jadwal yang ditambahkan—baik dari tombol **Tambah Keberangkatan** di dashboard maupun dari **Tambah Jadwal** di menu Jadwal—sehingga datanya selalu sinkron; jadwal mendatang tampil paling atas.

### Jadwal Keberangkatan
- Mencatat jadwal keberangkatan dengan empat data saja: **tanggal keberangkatan**, **nomor polisi**, **nama sopir**, dan **komisi keberangkatan**.
- **Satu alur tambah jadwal:** tombol **Tambah Keberangkatan** di dashboard dan tombol **Tambah Jadwal** di menu Jadwal membuka form yang sama. Jadwal yang disimpan langsung muncul di tabel Jadwal Keberangkatan dan daftar Jadwal Keberangkatan di dashboard.
- **Komisi otomatis menjadi pemasukan:** setiap jadwal yang disimpan dengan komisi akan membuat/memperbarui transaksi **pemasukan** berkategori `Komisi Keberangkatan` di menu Keuangan. Edit jadwal memperbarui nominal komisi di transaksi; hapus jadwal juga menghapus transaksi komisi terkait.
- Statistik jadwal (total jadwal, berangkat hari ini, akan datang, total komisi) serta filter periode (`Hari Ini`, `Akan Datang`, `7 Hari ke Depan`, `Bulan Ini`, `Sudah Lewat`) dan pencarian nomor polisi atau nama sopir.
- **Frekuensi keberangkatan per nomor polisi bulan ini:** ringkasan jumlah keberangkatan tiap mobil pada bulan berjalan (diurutkan dari yang paling sering), lengkap dengan bar visual, total komisi per nomor polisi, serta total nomor polisi aktif, total keberangkatan, dan total komisi bulan ini. Ringkasan ini selalu mencakup seluruh jadwal bulan berjalan dan tidak terpengaruh filter tabel.
- **Ekspor CSV** jadwal keberangkatan melalui tombol `Ekspor CSV` di halaman Jadwal Keberangkatan, sesuai filter/pencarian yang aktif. Kolom: Tanggal Keberangkatan, Nomor Polisi, Nama Sopir, Komisi (Rp).

### Keuangan
- **Pemasukan & Pengeluaran Hari Ini:** kartu ringkasan di bagian atas halaman Keuangan yang menampilkan total pemasukan hari ini, total pengeluaran hari ini, dan selisihnya (surplus/defisit), lengkap dengan jumlah transaksi, tombol cepat **+ Pemasukan** / **+ Pengeluaran** (tanggal otomatis hari ini), serta daftar transaksi hari ini yang bisa langsung diedit. Kartu ini selalu memakai tanggal hari ini dan tidak terpengaruh filter buku kas.
- Catat pemasukan dan pengeluaran (tanggal, nominal, keterangan), lengkap dengan edit dan hapus. **Tanpa metode pembayaran.**
- **Kategori khusus pemasukan** (`Tiket Penumpang`, `Sewa Armada`, `Paket Wisata`, `Komisi Keberangkatan`, `Pendapatan Lain`). Transaksi pengeluaran tidak memiliki kategori sehingga field kategori disembunyikan saat jenis **Pengeluaran** dipilih.
- **Hapus Semua Transaksi** melalui tombol `Hapus Semua` di kartu Riwayat Transaksi, dengan dialog konfirmasi yang menampilkan jumlah dan total transaksi. Aksi ini juga menghapus seluruh data **Jadwal Keberangkatan** agar datanya tetap sinkron.
- Filter berdasarkan kata kunci keterangan, jenis transaksi, kategori pemasukan (disembunyikan saat filter jenis Pengeluaran), dan bulan; total terfilter tampil otomatis.
- KPI dan rincian pengeluaran (per keterangan transaksi) mengikuti bulan yang dipilih (termasuk opsi **Semua Bulan**).
- Grafik **arus kas harian** 1 minggu atau 1 bulan (7 atau 30 hari terakhir) dengan ringkasan pemasukan, pengeluaran, dan selisih periode.
- **Ekspor CSV** sesuai filter aktif (UTF-8 dengan BOM, pemisah `;`, aman untuk Excel Indonesia, kutip dan formula di-escape). Kolom: Tanggal, Jenis, Keterangan, Kategori (hanya pemasukan), Nominal.

## Penyimpanan data

- Data disimpan di **localStorage browser** pada perangkat yang sama:
  - `lps_transactions_v1` — transaksi keuangan
  - `lps_schedules_v1` — jadwal keberangkatan
- Saat pertama kali dibuka (belum ada data tersimpan), aplikasi membuat **data contoh** untuk 6 bulan terakhir dan 12 jadwal (termasuk jadwal hari ini, mendatang, dan riwayat) yang tanggalnya mengikuti tanggal hari ini.
- Data contoh baru tersimpan permanen setelah ada perubahan pertama (tambah/edit/hapus).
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
