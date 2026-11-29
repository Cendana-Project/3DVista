# Showcase Inovasi (`/team`)

Catatan kerja untuk halaman **showcase peserta KIJB 2025** yang dibuka dari podium di tur 3DVista.
Dibuat 28 Nov 2026 di branch `kijb-v2`. Tujuan dokumen ini: supaya kita (atau siapa pun) bisa
kembali ke pekerjaan ini kapan saja tanpa menebak apa yang sudah dibuat, kenapa, dan apa yang belum.

## Ringkasnya

Sebelumnya detail peserta ditampilkan sebagai popup bawaan 3DVista dengan panah chevron untuk
pindah antar inovasi (UX kurang nyaman). Sekarang:

```
POI di podium  --klik-->  window.kijbOpenTeam('<kategori>')   (custom.js)
                              |
                              v
        overlay layar penuh di atas tur  =  iframe ke  /team/?embed=1&c=<kategori>
                              |
        daftar inovasi kategori  -->  detail inovasi  -->  (kembali ke daftar / tutup)
```

Overlay ditutup dengan tombol X, Esc, atau klik area gelap. Tur di bawahnya tidak dimuat ulang,
jadi posisi kamera user tetap sama. Halaman `/team` juga bisa dibuka sendiri (tanpa tur).

## Status (per 28 Nov 2026)

| Bagian | Status |
|---|---|
| Halaman `/team` (kategori, daftar, detail, responsif, mode embed) | Selesai, sudah diuji desktop, tablet, HP |
| Data 30 inovasi (judul resmi, kategori, urutan) | Selesai, dari `vote.kijbvirtualspace.com` |
| PDF submisi | 27 dari 30. 24 statis, 3 besar lewat R2 (**belum diunggah**, lihat TODO) |
| Deskripsi, video YouTube, Instagram, instansi | **Belum ada datanya** (kolom sudah disiapkan, otomatis tersembunyi bila kosong) |
| POI podium | **0 dari 6** tersambung sejak ekspor baru 29 Nov (sebelumnya 1, lewat patch yang ternyata memunculkan watermark; lihat bagian POI) |
| Pembuka overlay di tur | Selesai |
| Deploy ke staging / produksi | Lihat bagian Deploy. Produksi (`kijbvirtualspace.com`) sengaja tidak disentuh |

## Peta file

| Path | Fungsi |
|---|---|
| `public/Vista/team/index.html`, `team.css`, `team.js` | Halaman. Tanpa framework dan tanpa build step |
| `public/Vista/team/data/inovasi.json` | **Sumber data tunggal.** Edit file ini untuk menambah deskripsi, video, dst. |
| `public/Vista/team/pdf/<slug>.pdf` | 24 PDF statis (di bawah 25 MiB) |
| `functions/team/pdf/[[path]].js` | Pages Function: PDF dari R2 dulu, lalu jatuh ke file statis |
| `public/Vista/custom.js` | `window.kijbOpenTeam(kategori)` dan `kijbCloseTeam()` (bagian bawah file) |
| `public/Vista/custom.css` | Gaya overlay `.kijb-team-overlay` (bagian 5) |
| `scripts/upload-team-pdfs-to-r2.sh` | Mengunggah 3 PDF besar dari history git ke R2 |
| `server.js` | Rute `/team/` untuk jalur VPS/Docker (index direktori dimatikan di sana) |

## Data

`inovasi.json` punya `categories` (6, urutan podium) dan `items` (30). Field tiap item:

| Field | Wajib | Keterangan |
|---|---|---|
| `id` | ya | Slug unik, dipakai di URL (`#/pemda-kota/bogor-smart-health`) |
| `category` | ya | Salah satu id kategori |
| `order` | ya | Urutan dalam kategori |
| `short`, `title` | ya | Nama pendek (judul daftar) dan judul resmi lengkap |
| `pdf` | tidak | `pdf/<slug>.pdf`. Tombol "Lihat dokumen" |
| `pdfHost` | tidak | `"r2"` bila PDF > 25 MiB dan disajikan dari R2 (hanya catatan, kode tidak membacanya) |
| `description` | tidak | Teks biasa; baris kosong jadi paragraf |
| `video` | tidak | URL YouTube apa pun (`watch?v=`, `youtu.be`, `embed`, `shorts`). Jadi pemutar + tombol |
| `instagram` | tidak | URL `https://` |
| `org` | tidak | Nama instansi |

Field kosong (`null`) tidak ditampilkan. Semua teks dirender lewat `textContent` (aman dari XSS).

**Asal data:**
- Judul dan kategori: halaman publik `https://vote.kijbvirtualspace.com/<kategori>` (30 inovasi: 4+5+6+5+5+5).
- PDF: history git `kijb-v2` commit `3c0c07f11` (`public/Vista/files/`), dihapus di `ae6e895` ("remove unused PDFs").
  Dipetakan ke inovasi dengan **membaca teks halaman 1-2 tiap PDF** (`pdftotext`), bukan dari nama file.
  Nama file menyesatkan (mis. `Presentasi_en.pdf` = SIMOTIP, `7. PDF atau Slide Inovasi_en.pdf` = KETUPAT LEBARAN).
- Tanpa PDF: **e-Voting, BUNG SENJA, TAPAL DESA** (tidak ada file submisinya di sumber mana pun).
- PDF yang bukan peserta (tidak dipakai): `Buku Panduan KIJB`, `CTS DECK 1`, `Doc1` (kosong), `TITIK 0` (deck PT Titik Inovasi Teknologi).

**Peringatan soal data lama:** contoh "Port-KidD" (SMAN 1 Kota Bogor) dan ~30 deskripsi lain di
`locale/en.txt` branch `kijb-v2` (BERSEKA, TiTaTu, Depok Single Window, dst.) **bukan** peserta
di daftar vote 2025. Branch `main` tidak punya data peserta sama sekali (hanya 1 PDF, Buku Panduan).
Jangan mengira `main` sebagai sumber data.

## PDF besar (> 25 MiB)

Cloudflare Pages menolak file di atas 25 MiB. Tiga PDF melebihi itu: `apo-mayangan` (61 MB),
`ngupahan` (56 MB), `konservasi-mata-air` (29 MB). Mereka disajikan dari R2 lewat
`functions/team/pdf/[[path]].js` (key `team/pdf/<slug>.pdf`, binding `MEDIA_BUCKET`).

Sampai diunggah, tombol PDF ketiga inovasi itu menghasilkan 404:

```bash
export R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=kijb-v2
./scripts/upload-team-pdfs-to-r2.sh --dry-run   # lalu tanpa --dry-run
```

Token R2 (Object Read & Write, akun Cendana) dibuat di dashboard. **Hapus token setelah selesai.**

## POI di podium

> **ATURAN KERAS: jangan pernah mengubah `script_general.js` atau `script_mobile.js` setelah diekspor dari 3DVista Studio**
> (lihat `AGENTS.md`). Sejak TDV Player 0.2380, `lib/tdvplayer.js` memverifikasi hash SHA-256 (`"hash"`) di dalam kedua file
> itu. Satu karakter yang berubah membuat validasi gagal, dan player memaksa watermark **"Created by 3dvista Academic"**
> muncul (berkedip tiap 8 detik di atas tur).
>
> Kejadian nyata, 28 Nov 2026: `scripts/patch-team-poi.py` (sudah dihapus) mengubah aksi klik POI di kedua file itu.
> Hasil verifikasi dengan algoritma `scripts/sync-publish.ps1`: sebelum patch `hash_valid=true`, sesudah patch
> `hash_valid=false` untuk kedua file, dan watermark muncul di staging. Ekspor baru 29 Nov (`4e52e5e9c`) menimpa file itu
> sehingga hash valid lagi, **sekaligus menghapus sambungan POI ke `/team`**.

Tur punya 11 panorama. Podium kategori ada di `360_Exhibition_01`, `360_Booth_01`, `360_Booth_02`
(`Gallery_01..06` hanya ruang galeri dengan POI panah dan "Info Red 01" per peserta, belum dipakai di sini).

Satu-satunya POI podium yang sudah ada (belum bertindak untuk `/team`): "Info Red 01" di `360_Exhibition_01`
(yaw 113.23, pitch 3.43), podium berlabel **PEMDA KOTA**, area klik `HotspotPanoramaOverlayArea_0A29341B_1B0A_85C1_41A1_9AD7687FC6E6`.
Aksinya sekarang kembali ke toggle popup lama (`Container_047BEA97...`). Ukurannya kecil (hfov 6.56 derajat, ikon "i" merah di atas
layar besar podium), sehingga mudah terlewat.

**Satu-satunya cara yang benar:** atur aksi POI langsung di **3DVista Studio**, lalu ekspor ulang dan jalankan
`powershell -ExecutionPolicy Bypass -File scripts\sync-publish.ps1` (ia memverifikasi `watermark=false` dan `hash_valid=true`).
Untuk tiap POI podium, tambahkan aksi **Execute JS**:

| Podium | Isi aksi JS |
|---|---|
| BUMN / BUMD | `window.kijbOpenTeam('bumn-bumd')` |
| Kementerian / Lembaga / PT | `window.kijbOpenTeam('kementrian-lembaga-pt')` |
| Pemda Kabupaten | `window.kijbOpenTeam('pemda-kabupaten')` |
| Pemda Kota | `window.kijbOpenTeam('pemda-kota')` |
| Pemprov Jabar | `window.kijbOpenTeam('pemprov-jabar')` |
| SMP / SMA Sederajat | `window.kijbOpenTeam('smp-sma-sederajat')` |

Urutan podium dari kiri: BUMN/BUMD, Kementerian/Lembaga/PT, Pemda Kabupaten, Pemda Kota, Pemprov Jabar, SMP/SMA.
(Ejaan `kementrian` mengikuti slug di situs vote.) `kijbOpenTeam` didefinisikan di `custom.js`, yang tidak ikut ditimpa ekspor.
Saran: perbesar ikon POI di Studio (misalnya mendekati 9.5 derajat seperti "Info Red" lain) supaya mudah ditemukan.

Di `script_mobile.js` POI yang sama ada tetapi kontainer popup lama tidak ada, jadi di HP posisi tegak ia tidak berfungsi.
Aksi Execute JS di Studio menyelesaikannya, karena tidak bergantung pada kontainer itu.

## Batas ukuran file Pages (25 MiB) dan ekspor ulang

Ekspor ulang dari Studio dapat **mengembalikan file asli yang besar**, dan satu file di atas 25 MiB menggagalkan seluruh build.
Kejadian nyata, 29 Nov 2026 (`3e8144408`): `public/Vista/files/CTS DECK 1_en.pdf` kembali ke 35,3 MB (versi terkompres 20,06 MB
ada di commit `ae6e8950e`), dan ketiga project Pages gagal build. Audio `media/audio_*.mp3` juga kembali besar (21,6 dan 38,8 MB);
itu aman hanya di project yang membuang `media/` saat build (`kijb-staging`).

Setelah tiap ekspor, periksa sebelum push:

```bash
find public -type f -size +25M -not -path 'public/Vista/media/*'    # harus kosong
```

Perbaikan cepat untuk PDF itu: `git checkout ae6e8950e -- "public/Vista/files/CTS DECK 1_en.pdf"`.
Ide tahan lama (belum dikerjakan): layani `/files/*` dari R2 seperti `media/` dan buang `files/` pada build command.

## Cache (penting)

- `custom.css` / `custom.js` dirujuk dengan `?v=...` statis di `index.htm` dan `index.html` (di Pages tidak ada
  `server.js` yang menyisipkan versi dinamis). **Naikkan nilai `v` di kedua file itu setiap kali custom.css/js berubah**,
  kalau tidak pengunjung bisa memakai salinan lama berjam-jam. Versi sekarang: `20261128b`.
  Hal yang sama untuk `team.css`, `team.js`, dan `data/inovasi.json` (`?v=` di `team/index.html` dan `team.js`).
- `script_general.js` / `script_mobile.js` di-cache Cloudflare/browser sampai ~4 jam (`max-age=14400`).
  Setelah ekspor baru di-deploy, sebagian pengunjung baru melihat perilaku baru setelah itu.

## Deploy

- Staging: project Pages `kijb-staging` (akun Cendana), production branch `kijb-v2`, build command
  `rm -rf public/Vista/media`, output `public/Vista`, binding R2 `MEDIA_BUCKET` -> bucket `kijb-v2`.
  Tile `media/` disajikan dari R2 (lihat `functions/media`), disinkronkan oleh workflow
  `.github/workflows/sync-media-to-r2.yml`. Domain: `staging.kijbvirtualspace.com`.
  Workflow itu menyalin file yang baru atau berubah ukurannya (**menimpa** objek R2 yang berbeda) dan tidak pernah menghapus.
  Tambahkan tag `[sync-add-only]` ke pesan commit untuk sekali jalan yang hanya menambah objek yang belum ada (tanpa menimpa).
  Baris "local vs bucket" di akhir lognya akan berbeda (bucket menyimpan tile lama yang sudah tidak ada di repo); itu bukan error.
  Setelah ekspor ulang, cek apakah ada key `media/` baru yang belum ada di R2 (mis. `audio_147722AC..._en.mp3` pada ekspor 29 Nov);
  tanpa itu, file tersebut 404 di staging karena `media/` dibuang saat build Pages.
- **Setiap project Pages yang membangun `kijb-v2` butuh salah satu dari dua hal:** (a) binding R2 `MEDIA_BUCKET` ke bucket
  yang berisi `media/...` (dan build command `rm -rf public/Vista/media`), atau (b) tetap membawa `media/` sebagai file statis
  (mungkin hanya pada plan yang mengizinkan > 20.000 file). `functions/media` jatuh ke file statis bila binding atau objeknya tidak ada;
  bila keduanya tidak ada hasilnya 404. Sebelum perbaikan itu, project tanpa binding menjawab **500 untuk semua tile** dan tur
  macet di layar loading (kasus `3dvista-staging.pages.dev`, 28 Nov 2026).
- Binding R2 hanya bisa menunjuk bucket di **akun yang sama** dengan project Pages-nya.
- Produksi `kijbvirtualspace.com` memakai project lain (branch `main`) dan **belum** punya `/team`. Memindahkannya
  adalah pekerjaan terpisah.
- VPS/Docker (branch `main`): `server.js` melayani `/team/`, tapi **3 PDF besar tidak ada** di disk (hanya di R2/history),
  jadi tombol PDF-nya 404 di sana.

## Keputusan desain (supaya tidak diperdebatkan ulang tanpa konteks)

- **Overlay iframe, bukan tab baru:** user tetap di tur dan kembali ke posisi yang sama.
- **JSON statis, bukan membaca Worker `vote-kijb`:** tanpa backend, mudah diedit tim. Judul dan kategori disalin
  dari situs vote; bila daftar peserta di sana berubah, perbarui `inovasi.json` secara manual.
- **Hash routing (`#/kategori/id`):** jalan di hosting statis mana pun, tautan dalam bisa dibagikan, tombol back browser bekerja.
- **Tanpa framework:** satu halaman kecil, tidak perlu build step di Pages.
- **Halaman terpisah dari engine 3DVista:** popup native tidak ada di `script_mobile.js`, jadi satu halaman web
  memberi pengalaman sama di desktop dan HP.

## TODO / alasan untuk revisit

- [ ] Unggah 3 PDF besar ke R2 (`scripts/upload-team-pdfs-to-r2.sh`).
- [ ] Tambahkan 5 POI podium lainnya (Studio, lihat tabel di atas) dan verifikasi tiap podium membuka kategori yang benar.
- [ ] Isi `description`, `video`, `instagram`, `org` untuk 30 inovasi (butuh data dari panitia/peserta).
- [ ] Cari PDF untuk e-Voting, BUNG SENJA, TAPAL DESA.
- [ ] Putuskan nasib popup lama (`Container_047BEA97...` dan ~33 `window_*`) yang kini tidak terpakai; aman dibiarkan.
- [ ] Pindahkan `/team` ke produksi (`kijbvirtualspace.com`) setelah staging disetujui (`main`, project terpisah, akun lain).

## Cara menguji lokal

```bash
cd public/Vista && python3 -m http.server 8099      # lalu buka http://127.0.0.1:8099/team/
```

- Halaman: `/team/`, `/team/#/pemda-kota`, `/team/#/pemda-kota/bogor-smart-health`, `/team/?c=pemda-kota&embed=1`.
- Di tur, buka overlay tanpa mengklik POI: jalankan `window.kijbOpenTeam('pemda-kota')` di console.
- Memicu aksi klik POI sebenarnya: `tour._getRootPlayer()['HotspotPanoramaOverlayArea_0A29341B_1B0A_85C1_41A1_9AD7687FC6E6'].trigger('click')`.
- Server statis sederhana tidak menjalankan Pages Functions, jadi PDF yang hanya ada di R2 (3 besar) tidak bisa diuji lokal.
- Browser punya cache heuristik untuk file statis; saat menguji ubahan, segarkan dengan `fetch(url, {cache:'reload'})` atau hard refresh.
