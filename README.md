# Smart Warehouse — Lengkap (Tahap 1–13)

Aplikasi web statis (HTML/CSS/JS + IndexedDB + PWA). Data disimpan sebagai JSON di repo GitHub private.

## Status pengerjaan (baca ini dulu saat melanjutkan)
Cara kerja: kerjakan butir pertama yang belum ✅, kirim **hanya file yang berubah**, lalu perbarui tabel ini dan tambahkan bagian "Tahap N" di bawah.

| # | Fitur | Status |
|---|-------|--------|
| 1 | Perhitungan MRP multi-level (kebutuhan bersih, saran produksi/beli) | ✅ Tahap 7; PO sejak Tahap 8; lead time, MOQ, kelipatan, ekspor Excel sejak Tahap 9 |
| 2 | PO, penerimaan barang, status "sedang dipesan" (dihitung di MRP) | ✅ Tahap 8. Sisa: master pemasok (sekarang pemasok = teks bebas) |
| 3 | Parameter per part: stok pengaman, lead time, MOQ, kelipatan order | ✅ Tahap 9 (form + MRP), Excel part Tahap 10. Stok pengaman = Stok Min |
| 4 | Work order / SPK: status, jatuh tempo, reservasi stok, scrap & yield | ✅ Tahap 11 (versi awal: satu produk per SPK, tanpa ubah/tambah baris, tanpa waktu kerja) |
| 5 | Satuan ukur dan qty pecahan, konversi satuan beli/pakai | ✅ Tahap 10 (satuan + qty desimal). Sisa: konversi satuan beli ↔ pakai |
| 6 | Revisi & status BOM (draf/aktif, tanggal berlaku) | ✅ Tahap 13 (tanggal berlaku bersifat catatan, tidak berpindah otomatis) |
| 7 | Hak akses lebih halus (peran gudang/purchasing/produksi/viewer, izin per aksi) | ✅ Tahap 12 (izin per area; hanya di sisi tampilan, bukan keamanan server) |
| 8 | Satu part di beberapa lokasi | ⬜ |
| 9 | Cetak label QR | ⬜ |
| 10 | Backup/ekspor penuh, laporan stok rendah ke Excel | ⬜ |
| 11 | Opsional: lot/serial, harga & nilai stok, ABC, notifikasi | ⬜ |

Temuan review yang belum dikerjakan (bukan fitur): token & login hanya di sisi klien (butuh backend untuk keamanan nyata); stok dipotong ke 0 diam-diam bila dua perangkat offline mengeluarkan barang sama (`applyOp`); tidak ada pembatalan transaksi; geser rak tercatat di riwayat; `js/barcode.js` kemungkinan sisa lama; belum ada tes otomatis untuk `core.js`.

## Tahap 9: Parameter part, ekspor MRP, perbaikan form PO
- **Form PO**: baris item dan qty kini muat tanpa digeser (kolom qty lebar tetap, kolom item menyesuaikan).
- **Parameter perencanaan per part** (form Part → bagian bawah Stok minimum): **Lead time (hari)**, **MOQ**, **Kelipatan order**. Kosong/0 = tidak dipakai. Tersimpan di `parts.json` sebagai `lead`, `moq`, `lot`.
- **MRP**: input *Butuh tanggal* (opsional) per kebutuhan; tanggal diteruskan ke part di bawahnya (yang paling awal menang). Item beli menampilkan **jumlah yang disarankan** (kurang → naik ke MOQ → dibulatkan ke kelipatan) dan **pesan sebelum** = tanggal butuh − lead time (merah bila sudah lewat).
- **Item sama dari banyak produk/BOM digabung jadi satu baris**; kebutuhan dijumlahkan, dan stok/PO/stok min hanya dikurangkan sekali. Satu item tampil di level terdalamnya.
- **Ekspor Excel** (tombol di menu MRP): lembar *Pembelian* (siap cetak untuk purchasing: kebutuhan, kurang, jumlah dipesan, pesan sebelum, kolom Pemasok & Catatan kosong), *Produksi*, dan *Rincian* (semua item).
- Kolom Lead/MOQ/Kelipatan di Excel part ditambahkan di Tahap 10.
- File: `js/mrp.js`, `js/po.js`, `js/forms.js`, `js/core.js`, `sw.js` (cache v12), `README.md`.

## Tahap 10: Satuan ukur & qty desimal
- Setiap part punya **Satuan ukur** (`uom`, mis. pcs, m, kg, L, set; kosong = pcs), diisi di form Part (ada saran satuan, boleh mengetik sendiri).
- **Qty boleh desimal, maksimal 3 angka di belakang koma** (mis. 12,5 m): stok, stok minimum, jumlah stok masuk/keluar, hitungan opname, qty per unit di BOM, qty & penerimaan PO, MOQ, kelipatan. Hasil hitung dibulatkan 3 desimal agar tidak muncul selisih seperti 0,30000000004.
- Tetap bilangan bulat: jumlah **unit produksi** (BOM × unit) dan jumlah unit di assembly. Lead time dalam hari.
- Satuan tampil di: daftar Part, Dashboard, dialog Ubah stok, PO, MRP, dan ekspor Excel MRP.
- **Excel part**: kolom baru `Satuan, Lead Time, MOQ, Kelipatan` (ekspor, impor, tombol *Template*). Impor tanpa kolom itu tidak mengubah nilai yang sudah ada.
- `templates/template-part.xlsx` di repo adalah salinan lama; template terbaru diunduh lewat tombol *Template* di aplikasi.
- Belum: konversi satuan beli ↔ pakai (mis. beli per roll, pakai per meter); satuan di Riwayat dan detail BOM.
- File: `js/core.js`, `js/store.js`, `js/forms.js`, `js/sheets.js`, `js/bom.js`, `js/opname.js`, `js/dashboard.js`, `js/parts.js`, `js/po.js`, `js/mrp.js`, `sw.js` (cache v13), `README.md`.

## Tahap 11: SPK (work order) assembly
- Menu baru **SPK** (lihat: izin menu Part & BOM; buat/rilis/terima/batal: izin *Ubah data*). Data di `data/spk.json` (dibuat otomatis), database lokal naik ke versi 3.
- Alur: **Rencana** → **Rilis** → **Di assembly** → **Selesai** (atau **Dibatalkan** bila masih Rencana).
  - *SPK baru*: pilih BOM, jumlah unit, tanggal butuh (opsional). Status Rencana: stok belum dipotong, tetapi **bahannya dicadangkan**; SPK lain dan MRP memperhitungkannya.
  - *Rilis*: memotong bahan seperti "Kirim ke assembly" (riwayat memuat no SPK dan no **run**, hasil tercatat "di assembly"). Ditolak bila bahan kurang setelah dikurangi cadangan SPK lain.
  - *Terima hasil*: isi **hasil baik** (masuk stok gudang) dan **scrap** (dicatat di riwayat sebagai *Scrap assembly*, tidak masuk stok). Boleh bertahap; SPK Selesai bila baik + scrap = jumlah unit. Yield = baik ÷ unit.
- Tanggal butuh yang lewat ditampilkan merah (*terlambat*) selama SPK masih berjalan.
- **MRP**: bahan SPK berstatus Rencana otomatis ikut sebagai kebutuhan (ditandai "untuk SPK"), jadi **jangan menginput ulang** produk yang sama di MRP.
- "Kirim ke assembly" langsung dari BOM/Dashboard tetap ada (tanpa SPK) untuk pemakaian cepat.
- Belum: ubah jumlah SPK setelah dibuat (batalkan lalu buat ulang), satu SPK banyak produk, waktu/jam kerja, penjadwalan kapasitas, scrap bahan (bukan hasil).
- **Layar diagnosis (`index.html`)**: bila aplikasi gagal tampil, muncul layar "Aplikasi gagal dimuat" yang menyebut file mana yang hilang (salah folder / belum diunggah) atau versinya tidak cocok, plus tombol *Muat ulang bersih* (tidak menghapus data gudang maupun antrean sinkronisasi). Setiap pembaruan harus mengunggah **semua** file yang disebut pada tahap itu.
- **Jika halaman kosong setelah memperbarui file:** database lokal naik versi dan tertahan bila masih ada tab/jendela lain aplikasi ini (termasuk aplikasi terpasang) yang terbuka. Tutup semuanya lalu muat ulang. Sejak perbaikan ini, aplikasi menampilkan pesan itu dan tab baru melepas database otomatis saat ada pembaruan berikutnya.
- File baru `js/spk.js`; berubah: `js/core.js`, `js/store.js`, `js/db.js`, `js/sync.js`, `js/report.js`, `js/app.js`, `js/mrp.js`, `sw.js` (cache v14), `README.md`.

## Tahap 12: Hak akses per area
- Menu **User → Hak akses**: selain centang menu (Dashboard, Part & BOM, Riwayat), ada pilihan per area: **Part** (tambah/ubah, impor Excel), **Stok** (masuk/keluar, opname), **BOM**, **PO**, **SPK**, **MRP**. Tiap area: *Tidak / Lihat / Ubah* (Stok: Tidak/Ubah; MRP: Tidak/Lihat).
- Menu **SPK, PO, MRP** muncul bila area itu minimal *Lihat*; tombol buat/ubah hanya muncul bila *Ubah*.
- **Peran siap pakai** (pilihan di form user, nilainya masih bisa diubah): *Gudang* (ubah stok & PO), *Purchasing* (ubah PO), *Produksi* (ubah SPK), *Hanya lihat*.
- **Akun lama tidak berubah**: user tanpa pengaturan baru mengikuti izin lama (menu Part & BOM = boleh lihat semua area; "ubah data" = boleh ubah semua area) sampai admin menyimpan ulang akunnya. Admin tetap penuh.
- Penting: izin ini mengatur **tampilan dan tombol di aplikasi**. Karena token GitHub berada di perangkat, ini belum menjadi pengaman terhadap orang yang sengaja mengakali; keamanan sungguhan butuh backend (lihat temuan review di atas).
- Belum: izin terpisah untuk hapus data, opname, ubah denah rak, dan hapus BOM (masih mengikuti area/admin seperti sebelumnya).
- File: `js/core.js` (level, `canView`, `canEdit`, `ROLE_PRESETS`), `js/store.js`, `js/users.js`, `js/app.js`, `js/dashboard.js`, `js/forms.js`, `js/parts.js`, `js/bom.js`, `js/po.js`, `js/spk.js`, `README.md`.

## Tahap 13: Revisi BOM (draf / aktif / tanggal berlaku)
- Setiap BOM punya **nomor revisi** (BOM lama = Rev 1), **berlaku sejak** (tanggal), dan catatan revisi. Daftar part yang dipakai MRP, SPK, dan "Kirim ke assembly" selalu **revisi aktif**.
- **Edit BOM** kini punya *Catatan revisi*, *Tanggal berlaku*, dan dua tombol:
  - **Terbitkan revisi**: perubahan langsung aktif, nomor revisi naik, revisi lama diarsipkan. Tanggal berlaku tidak boleh di masa depan.
  - **Simpan sebagai draf**: BOM aktif tidak berubah. Draf bisa dilanjutkan kapan saja (*Lanjut edit*), diterbitkan (*Terbitkan*), atau dibuang (*Buang draf*) dari detail BOM. Tanggal berlaku pada draf = rencana.
- Detail BOM menampilkan revisi aktif, banner draf yang menunggu, dan **Riwayat revisi** (tanggal berlaku → berakhir, siapa, catatan, ringkasan perubahan ke revisi berikutnya, mis. `K-01 2.5→3`, `+C-02 4`, `−C-03`).
- **Impor Excel yang menggantikan BOM lama** otomatis menjadi revisi baru (catatan "Impor Excel"); revisi lama dan draf yang sedang menunggu tetap tersimpan.
- Riwayat: *Ubah BOM* mencatat `rev N`; ada aksi baru *Draf revisi BOM* dan *Buang draf BOM*. Catatan SPK dan riwayat "kirim ke assembly" memuat **BOM rev** yang dipakai, bersama daftar part saat itu.
- Data revisi disimpan di dalam record BOM (`data/bom.json`); tidak ada file atau database baru, jadi tidak perlu menutup tab lain.
- Belum: berpindah otomatis ke draf saat tanggal berlaku tiba (terbit tetap manual), SPK/PO memilih revisi tertentu, ekspor Excel riwayat revisi, status "nonaktif/usang" untuk produk.
- File: `js/core.js`, `js/store.js`, `js/bom.js`, `js/report.js`, `README.md`.

## Letak file (repo aplikasi `warehouse-app`, publik)
Letakkan file **persis di folder yang tertulis**; file bernama sama ditimpa. Repo data tidak perlu diunggah apa pun.

| File | Letak di repo | Keterangan |
|------|---------------|------------|
| `README.md` | akar repo | ganti |
| `index.html` | akar repo | ganti (layar diagnosis) |
| `sw.js` | akar repo | ganti (versi cache naik) |
| `mrp.js` | folder `js/` | **baru** (Tahap 7) |
| `po.js` | folder `js/` | **baru** (Tahap 8) |
| `spk.js` | folder `js/` | **baru** (Tahap 11) |
| `app.js`, `core.js`, `store.js`, `sync.js`, `db.js`, `report.js`, `forms.js`, `sheets.js`, `bom.js`, `opname.js`, `dashboard.js`, `parts.js`, `users.js`, `po.js`, `spk.js` | folder `js/` | ganti, hanya bila disertakan pada pengiriman |

Setelah mengunggah: tunggu GitHub Pages selesai, lalu tutup dan buka lagi aplikasi agar versi baru dimuat.
Di bawah ini hanya aturan kerja untuk AI: setiap pengiriman berisi file yang berubah saja, dan bagian ini dilengkapi dengan file barunya.

## Pasang (sekali, ±10 menit)

> Sudah memasang Tahap 1 atau 2? Cukup ganti semua file di repo aplikasi dengan isi zip ini. Data di repo private tidak berubah.
> Setelah GitHub Pages memperbarui situs, tutup dan buka lagi aplikasinya (di HP: tutup lalu buka ulang) agar versi baru dimuat.

**1. Repo aplikasi (publik)**
- GitHub → New repository → nama `warehouse-app` → Public.
- Upload seluruh isi folder ini (index.html, css/, js/, icons/, manifest.json, sw.js).
- Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
- Alamat aplikasi: `https://USERNAME.github.io/warehouse-app/`

**2. Repo data (private)**
- New repository → nama `warehouse-data` → **Private** → centang *Add a README file*.
- Biarkan kosong. Aplikasi membuat folder `data/` sendiri saat pertama terhubung.

**3. Token akses**
- GitHub → Settings → Developer settings → Personal access tokens → *Fine-grained tokens* → Generate.
- Repository access: *Only select repositories* → pilih `warehouse-data`.
- Permissions → Repository permissions → **Contents: Read and write**.
- Salin token. Token hanya boleh dipakai untuk repo data ini.

**4. Pertama kali dibuka**
- Buka alamat aplikasi → isi akun GitHub, `warehouse-data`, branch `main`, token → *Hubungkan*.
- Masuk dengan `admin` / `admin123` → aplikasi meminta password baru.
- Ulangi langkah "Hubungkan" (isi token) di setiap perangkat lain.

## Cara pakai
- **Cari**: ketik no item, nama, atau kode lokasi (mis. `A13`). Kode muncul berkedip di rak.
- **Ketuk sel rak** yang terisi untuk melihat part di sel itu.
- **Ubah stok**: ikon ↕ di baris part → Tambah / Kurang.
- **Part baru**: tombol "Part baru" di panel daftar.
- **Admin**: "Atur rak" → geser rak, ketuk rak untuk ubah ukuran/hapus, "Rak baru" untuk menambah.
- **Tampilan**: ikon bulan/matahari = gelap/terang. ⋯ → Pengaturan → Otomatis / Mobile / Desktop.

## Tahap 2: Part & BOM
- **Template**: `templates/template-part.xlsx` dan `templates/template-bom.xlsx` (juga tombol *Template* di aplikasi).
  Baris contoh berawalan `CONTOH-` dilewati otomatis saat impor.
- **Part**: kolom `No Item, Nama Part, Spesifikasi, Total Qty, Rak, Kolom, Baris`. Impor menampilkan pratinjau (baru / sudah ada / baris bermasalah) sebelum disimpan.
  Part yang sudah ada dilewati; admin bisa memilih *perbarui* (nama, lokasi, dan qty diganti sesuai file).
- **BOM**: baris 1 = `Nama Produk` + `No Item Produk`, lalu tabel part yang sama. `Total Qty` di BOM = kebutuhan per 1 produk.
  Satu file boleh berisi banyak produk (satu sheet per produk). Part yang belum ada dibuat otomatis dengan stok 0.
- Detail BOM menampilkan kebutuhan vs stok untuk jumlah produksi tertentu, dan berapa unit yang bisa dibuat dari stok sekarang.
- Ekspor menghasilkan file dengan format yang sama, jadi bisa diedit lalu diimpor kembali.
- Impor/hapus part: perlu izin ubah data. Hapus part dan hapus BOM: khusus admin.
- Pencarian ada di `js/search.js` (terpisah dari `core.js`). Bila Anda sudah punya versi perbaikan sendiri, tempel fungsi `matchParts` Anda di file itu.

## Tahap 3: User, Riwayat, Scan QR code
- **User** (khusus admin): buat user, atur akses menu (Dashboard, Part & BOM, Riwayat) dan izin *Ubah data* (stok, part, impor Excel, BOM), nonaktifkan akun, reset password.
  User baru wajib mengganti password saat login pertama. Admin tidak bisa menurunkan/menonaktifkan dirinya sendiri, dan harus selalu ada minimal satu admin aktif.
  Perubahan hak akses berlaku otomatis di perangkat user (paling lambat ±30 detik atau saat aplikasi dibuka lagi).
- **Riwayat**: semua aksi per user (stok masuk/keluar dengan stok akhir, part, impor, rak, BOM, user), per bulan.
  Filter bulan, user, jenis aksi, dan kata kunci; ekspor ke Excel. Tetap tampil (data terakhir) saat offline.
- **Scan QR code**: ikon kamera di kolom pencarian dan di isian *No item* pada form Part baru.
  - Kamera otomatis zoom **3x** dan hanya area di dalam **kotak** yang dibaca. Tombol "Zoom 3×/1×" untuk beralih bila QR besar atau Anda terlalu dekat.
  - Memakai zoom kamera asli bila perangkat mendukung (Android), sisanya zoom digital (iPhone/Safari).
  - Bila browser punya `BarcodeDetector` (Chrome Android) dipakai lebih dulu; bila tidak, pembaca QR bawaan (`js/qr.js`) yang bekerja, termasuk di iPhone/Safari dan Firefox.
  - Barcode 1D (Code128, EAN, dll.) hanya terbaca di browser yang punya `BarcodeDetector`. Pembaca 1D bawaan sudah dihapus.
  - Tahan QR yang miring/berputar dan QR terbalik (terang di atas gelap). Ada isian "atau ketik kode" bila QR rusak.
  - Scanner barcode fisik (USB/Bluetooth) juga bisa: klik kolom pencarian lalu pindai. Scanner biasanya mengetik kode + Enter.
  - Kamera butuh HTTPS. GitHub Pages sudah HTTPS.
  - Kode yang tidak ada di sistem menampilkan tombol "Tambah part dengan no item ini".

## Tahap 4: Cari produk, Stok minimum, Opname
- **Cari produk (BOM) di Dashboard**: ketik no item atau nama produk yang sudah diimpor lewat BOM (mis. `x100`).
  - Hasil pencarian memisahkan **Produk (BOM)** dan **Part**. Bila yang cocok hanya satu produk, seluruh part-nya langsung tampil, dan lokasinya berkedip di denah.
  - Isi jumlah produksi, lalu ketuk **Konfirmasi · potong stok**. Setelah dialog konfirmasi, stok semua part dipotong sesuai BOM × jumlah dalam satu operasi: semua berhasil atau tidak sama sekali.
  - Part yang kurang ditandai merah dan tombol dikunci. Part yang belum terdaftar di daftar Part juga memblokir pemotongan.
  - Tombol **Potong stok** juga ada di detail BOM (Part & BOM → BOM). Setiap pemotongan tercatat di Riwayat per part; kolom Aksi berisi **nama produknya** dan catatannya "N unit · no item produk".
  - **Edit BOM** (tombol di detail BOM dan di Dashboard saat produk dibuka): ubah nama produk, hapus part, ubah qty per unit, dan tambah part dengan mencari no item/nama (atau "Part baru" bila belum terdaftar). Tercatat di Riwayat sebagai "Ubah BOM".
  - Perbandingan panel denah : daftar tetap 70 : 30 saat produk dibuka.
  - Mengetik nama part (mis. `baut`) tetap hanya menampilkan part.
- **Notifikasi stok minimum**: isi *Stok minimum* di form part atau kolom **Stok Min** pada Excel (template Part sudah punya kolom ini; kosong = tidak diubah, 0 = tanpa batas).
  - Part dengan stok ≤ minimum: angka berwarna kuning, ada lencana merah di menu Part & BOM, dan toast saat login.
  - Toast juga muncul tepat saat stok baru turun melewati batas (ubah stok, potong BOM, atau opname).
  - Tombol "⚠ N stok rendah" di Dashboard dan "Stok rendah (N)" di tab Part menyaring daftar. Ekspor Part menyertakan Stok Min.
- **Stok opname per rak** (Part & BOM → Opname):
  - Pilih rak, isi hitungan fisik tiap part (urut baris lalu kolom), selisih tampil langsung. Tombol "Pindai part" melompat ke part yang QR-nya dipindai.
  - Part yang dikosongkan **tidak diubah**. "Sisanya sesuai sistem" mengisi sisa dengan stok sistem (hanya bila fisiknya sudah diperiksa).
  - Draf hitungan tersimpan di perangkat dan dilanjutkan otomatis bila aplikasi ditutup.
  - Tinjau selisih lalu simpan: stok sistem diganti menjadi hitungan fisik. Riwayat mencatat tiap selisih dan ringkasan opname. Kartu rak menampilkan opname terakhir (kapan dan oleh siapa).
  - Hitungan didasarkan pada selisih, jadi perubahan stok oleh user lain saat Anda menghitung tidak saling menimpa.

## Tahap 5: Status masuk/keluar, assembly, WIP
Alur: **Part → (keluar ke assembly) → dikerjakan di assembly → WIP kembali ke gudang → dirakit lagi → produk jadi → dijual ke customer.**

- **Status setiap barang masuk/keluar** (wajib dipilih di dialog *Ubah stok*; tombol Simpan terkunci sebelum dipilih):
  - **Masuk**: Pembelian · Dari proses assembly · Lainnya (retur / koreksi, wajib isi alasan)
  - **Keluar**: Ke proses assembly · Ke customer · Lainnya (rusak / koreksi, wajib isi alasan)
  - Kolom catatan menyesuaikan status: supplier / no PO, no SPK, customer / no DO.
  - Riwayat menampilkan status di bawah nama aksi, ada filter **Status** (mis. Keluar · Ke customer), dan kolom *Status* ikut di ekspor Excel.
    Data lama tanpa status ditampilkan kosong (filter "Tanpa status"); pemakaian BOM lama dianggap "Ke assembly".
- **Jenis item**: *Part (komponen)*, *WIP (setengah jadi)*, *Produk jadi*. Diatur di form part (kolom Jenis) atau otomatis dari BOM.
- **Hasil BOM**: tiap BOM punya jenis hasil **WIP** atau **Produk jadi** (Edit BOM → *Hasil BOM ini*, atau sel `Jenis Hasil` di baris 1 Excel BOM; kosong = WIP).
  Item hasil dibuat otomatis dengan no item = no item produk BOM, stok 0, dan bisa diberi lokasi rak. BOM produk jadi boleh berisi WIP + part biasa.
- **Kirim ke assembly** (tombol di mode produk Dashboard dan di detail BOM; dulu bernama "Potong stok"): stok semua part dipotong dengan status *Ke proses assembly*,
  hasilnya dicatat **sedang di assembly** (jumlah unit tampil di daftar, kartu BOM, dan Part & BOM).
- **Terima hasil**: tombol di mode produk / detail BOM membuka dialog stok masuk berstatus *Dari proses assembly*, jumlah terisi otomatis sebanyak yang masih di assembly,
  dan bisa langsung memilih rak untuk item yang belum punya lokasi. Terima sebagian diperbolehkan (sisa tetap tercatat di assembly);
  centang *Tutup sisa di assembly* bila sisanya tidak akan kembali. Tombol *Terima semua* ada di dialog stok item WIP/Jadi.
- **Pencarian Dashboard**: pilihan **Semua · Part · BOM · WIP · Jadi** di samping kolom pencarian (pilihan diingat).
  *Semua* menampilkan BOM (resep) dan stok part/WIP/produk jadi sekaligus; *Part* hanya komponen; *WIP* hanya setengah jadi yang sudah kembali ke gudang; *BOM* hanya resep produk.
  Tab Part punya filter jenis yang sama.
- Perubahan data memakai selisih (delta) seperti sebelumnya, jadi dua perangkat yang bekerja bersamaan tidak saling menimpa, termasuk jumlah "di assembly".

## Tahap 6: Alur assembly yang konsisten + detail item + traceability
Alur: **Part → Gudang → Assembly → WIP → Gudang WIP → Assembly lanjutan → Produk jadi → Customer.**

- **Terima hasil assembly dibatasi**: jumlah yang diterima tidak boleh melebihi yang masih di assembly (mis. di assembly 100, sudah kembali 30 → maksimal 70).
  Item tanpa produksi berjalan tidak bisa menerima. Dicatat di riwayat sebagai **Terima assembly** (`ASSEMBLY_RETURN`, aksi `asm_return`).
- Status **Dari proses assembly** hanya untuk WIP / Produk jadi. Retur part biasa memakai **Lainnya** (alasan wajib).
- **WIP kirim lagi ke assembly**: *Keluar → Ke proses assembly* pada item WIP/Jadi mengurangi stok gudang dan **menambah di assembly**; diterima kembali lewat *Dari proses assembly*.
- **Status inventory** (diturunkan, tidak disimpan): Part `AVAILABLE`/`HABIS`, WIP `WIP`, produk jadi `FINISHED_GOOD`, tidak ada stok tapi masih di assembly `IN_ASSEMBLY`.
  Di riwayat, status setelah transaksi: keluar ke customer `SOLD`, ke assembly `IN_ASSEMBLY`, masuk `AVAILABLE`/`WIP`/`FINISHED_GOOD`. Jumlah **terjual total** tercatat per item (delta, aman multi-perangkat).
- **Detail item** (ikon ⓘ di tiap baris, atau tombol *Detail* di dialog stok): Kode, Nama, Jenis, Qty, Status, Lokasi, Sedang assembly, terjual, stok minimum,
  pohon **Tersusun dari** (produk jadi → WIP → part, jumlah per 1 unit), **Dipakai di BOM**, dan **Riwayat item** 3 bulan terakhir.
- **Riwayat** kini memuat Jenis, Status, Status Inventory, **Asal → Tujuan** (mis. `A11 → ASSEMBLY`, `ASSEMBLY → B21`, `B21 → CUSTOMER`) dan nomor **run** produksi.
  Entri lama tanpa status tetap tampil (asal/tujuan diturunkan dari aksi + status + lokasi). Ekspor Excel ikut kolom baru.
- **Traceability**: setiap *Kirim ke assembly* mencatat `run` yang sama pada ringkasan dan semua bahan yang dipakai, plus salinan resep saat itu (`bomLines`), jadi asal material tetap terbaca walau BOM diubah kemudian.
- **Validasi tambahan**: jenis item hasil BOM mengikuti BOM (tidak bisa diubah jadi Part); item hasil BOM atau yang masih di assembly tidak bisa dihapus; BOM yang memakai dirinya sendiri (langsung/lewat WIP lain) ditolak.
- Scan QR menemukan Part, WIP, dan Produk jadi; bila item di luar cakupan pencarian aktif, cakupan otomatis pindah ke *Semua*.
- Data lama tetap aman: `kind` kosong = Part, BOM tanpa `kind` = WIP, riwayat tanpa status tetap tampil. Tidak ada migrasi data.

## Tahap 7: Perhitungan MRP
- Menu baru **MRP** (izin sama dengan menu Part & BOM). Pilih produk/WIP dan jumlah → **Tambah kebutuhan**; boleh beberapa produk sekaligus. Daftar kebutuhan hanya tersimpan selama aplikasi terbuka.
- BOM diledakkan **multi-level** (produk jadi → WIP → part). Per item: `kebutuhan kotor + Stok Min − stok gudang − yang sedang di assembly = kurang`.
  Item yang punya BOM ditandai **Produksi**, item tanpa BOM ditandai **Beli**. Stok yang sama tidak dihitung dua kali walau dipakai banyak BOM.
- Hanya membaca data: tidak ada perubahan skema atau commit baru. BOM melingkar dilaporkan, tidak dihitung.
- Ekspor Excel, lead time, MOQ, dan kelipatan: lihat Tahap 9.
- File: `js/mrp.js` (baru), `js/app.js` (menu), `sw.js` (cache v10).

## Tahap 8: Purchase Order & penerimaan barang
- Menu baru **PO** (lihat daftar: izin menu Part & BOM; buat/terima/tutup: izin *Ubah data*).
- **PO baru**: no PO (terisi otomatis, boleh diubah), pemasok (teks; saran dari PO sebelumnya), baris item + qty, catatan. Item harus sudah ada di daftar Part.
- **Terima barang**: buka PO → isi jumlah yang datang (boleh sebagian, maksimal sebesar sisa) → stok bertambah, riwayat tercatat sebagai *Masuk · Pembelian* dengan catatan `PO … · pemasok`. Status PO: Terbuka → Sebagian diterima → Selesai.
- **Tutup / batalkan sisa**: sisa yang tidak akan datang tidak lagi dihitung sebagai "dipesan". PO tanpa penerimaan menjadi *Dibatalkan*.
- **MRP** kini mengurangi kebutuhan dengan jumlah yang masih dipesan (kolom *Dipesan*, hanya untuk item yang dibeli).
- Data baru: `data/po.json` di repo data, **dibuat otomatis** oleh aplikasi (tidak perlu diunggah). Database lokal naik ke versi 2 secara otomatis.
- File: `js/po.js` (baru), `js/core.js`, `js/store.js`, `js/sync.js`, `js/db.js`, `js/mrp.js`, `js/report.js`, `js/app.js`, `sw.js`.

## Catatan penting
- Setiap aksi langsung di-commit ke repo data. Tanda di kanan atas menunjukkan status sinkronisasi.
- Offline: aksi masuk antrean dan terkirim otomatis saat online lagi.
- Login/role di web statis bukan keamanan tingkat tinggi: siapa pun yang memegang token GitHub dapat mengubah data langsung di repo. Pengaman utamanya adalah token (fine-grained, hanya repo data) dan repo private. Jangan bagikan token ke orang yang tidak perlu; cabut token di GitHub bila perangkat hilang.
- Baris 1 ada di paling atas rak. Jika di gudang Anda baris 1 = paling bawah, ubah `ROW1_ON_TOP` di `js/core.js`.
- Kolom dan baris dibatasi 1–9 agar kode lokasi (mis. A13) tidak ambigu.

## Struktur
```
index.html  manifest.json  sw.js
css/   themes.css  main.css
js/    app.js  core.js  db.js  github.js  sync.js  store.js  ui.js
       search.js  map.js  dashboard.js  forms.js
       parts.js  bom.js  opname.js  sheets.js  xlsx.js
       users.js  report.js  scanner.js  qr.js  mrp.js  po.js
icons/  templates/
```
Data di repo private: `data/parts.json`, `racks.json`, `users.json`, `bom.json`, `history-YYYY-MM.json`.

## Ide lanjutan (belum ada)
- Daftar surat perintah kerja (SPK) assembly dengan nomor dan batas waktu, cetak label QR per part/rak, laporan stok rendah ke Excel, notifikasi di luar aplikasi (email/WhatsApp).
