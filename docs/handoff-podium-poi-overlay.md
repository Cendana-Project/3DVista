# Handoff: popup web di POI podium (tanpa tab baru)

Untuk engineer yang melanjutkan pekerjaan POI podium di tur KIJB Virtual Space.
Dokumen ini menjelaskan **mekanismenya**. Status pekerjaan, data, dan TODO lengkap ada di
[`team-showcase.md`](team-showcase.md).

Branch: `kijb-v2` (commit `48608fd0d` showcase, `b0ef204f4` perapian popup).
Staging: `https://staging.kijbvirtualspace.com` (project Pages `kijb-staging`).

## Masalahnya

Podium menampilkan detail peserta lewat popup native 3DVista dengan panah chevron. Kita ingin POI di podium
membuka **halaman web** (`/team`: daftar inovasi, lalu detail) **tanpa membawa user keluar dari tur**.
Tab baru (`window.open`) membuat user kehilangan posisi di tur, apalagi di HP.

## Idenya dalam satu gambar

```
klik POI  -->  aksi JS di tur:  window.kijbOpenTeam('pemda-kota')
                      |
                      v   (custom.js)
   <div id="kijb-team-overlay">  position:fixed; inset:0; z-index sangat tinggi
        <iframe src="team/?embed=1&c=pemda-kota">          <-- halaman web kita
                      |
   tombol X / Esc / klik area gelap  -->  overlay dihapus dari DOM
```

Tur 3DVista **tidak dimuat ulang dan tidak di-pause**; overlay hanya lapisan HTML di atasnya. Saat ditutup,
user kembali ke posisi kamera yang sama. Tiga bagian yang bekerja sama:

### 1. Aksi di POI (3DVista memanggil fungsi global)

Aksi klik sebuah POI di 3DVista boleh berupa JavaScript. Kita hanya memanggil satu fungsi global:

```js
try{window.kijbOpenTeam('pemda-kota')}catch(e){console.log(e)}
```

Di Studio: pilih POI, Action **Execute JS**, isi `window.kijbOpenTeam('<id-kategori>')`.
Id kategori: `bumn-bumd`, `kementrian-lembaga-pt`, `pemda-kabupaten`, `pemda-kota`, `pemprov-jabar`, `smp-sma-sederajat`
(ejaan `kementrian` mengikuti slug di situs vote).

Di build yang sudah diekspor, aksi itu tersimpan sebagai string `"click"` pada objek `HotspotPanoramaOverlayArea_...` di
`public/Vista/script_general.js` dan `script_mobile.js`. **Jangan pernah mengedit kedua file itu setelah ekspor**
(lihat peringatan di bawah). Untuk build ini aksi dipasang saat runtime oleh `custom.js` (lihat "Status POI"), atau diatur di Studio.

### 2. Pembuka overlay (`public/Vista/custom.js`, bagian bawah file)

`custom.js` dimuat `defer` oleh `index.htm`/`index.html`, jadi `window.kijbOpenTeam` sudah ada sebelum user sempat klik.
Intinya:

```js
window.kijbOpenTeam = function (category) {
  if (document.getElementById('kijb-team-overlay')) return;      // cegah dobel
  lastFocus = document.activeElement;                            // untuk mengembalikan fokus
  var overlay = document.createElement('div');                   // role=dialog aria-modal=true
  var frame   = document.createElement('iframe');
  frame.src   = 'team/?embed=1' + (category ? '&c=' + encodeURIComponent(category) : '');
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });  // klik area gelap
  overlay.appendChild(frame); document.body.appendChild(overlay);
  document.addEventListener('keydown', onKey, true);             // Esc menutup
  window.addEventListener('message', onMessage);                 // iframe minta ditutup
};
```

- `src` memakai **URL relatif** (`team/...`), jadi benar di `/` (Pages) maupun `/3DVista/` (VPS).
- Gaya overlay ada di `custom.css` (bagian 5): `position:fixed; inset:0; z-index:2147483000`, panel maks 1100 px,
  layar penuh di HP, sudut membulat dan bayangan di desktop (>= 900x600).
- Menutup: hapus node dari DOM, lepas listener, kembalikan fokus ke elemen sebelumnya. Ada juga `window.kijbCloseTeam()`.

### 3. Halaman di dalam iframe (`public/Vista/team/`)

Halaman statis biasa (HTML + CSS + JS tanpa framework). Dengan `?embed=1` ia:
- menampilkan tombol **X** dan menyembunyikan lebar maksimum (mengisi seluruh iframe, scroll di dalam),
- menutup lewat `postMessage` ke parent (iframe tidak boleh menghapus dirinya sendiri):

```js
window.parent.postMessage({ type: 'kijb-team-close' }, location.origin);   // team.js
```

Parent (`custom.js`) hanya menerima pesan bila **origin sama** dan `type === 'kijb-team-close'`:

```js
function onMessage(e) {
  if (e.origin !== window.location.origin) return;
  if (e.data && e.data.type === 'kijb-team-close') close();
}
```

`?c=<kategori>` menentukan kategori (diisi oleh POI). **Tidak ada tombol kembali dan tidak ada navigasi riwayat** di dalam iframe:
user berpindah kategori lewat POI podium. Detail tampil di panel kanan (desktop) atau sebagai akordeon di bawah item (HP).

## Kenapa iframe, bukan alternatifnya

| Opsi | Masalah |
|---|---|
| `window.open` / tab baru | User meninggalkan tur; di HP terasa terputus |
| Popup native 3DVista (`WebFrame` di `Window`) | Harus dibuat per komponen di Studio; popup galeri lama **tidak ada** di `script_mobile.js`; chevron sulit dinavigasi |
| Navigasi penuh ke `/team` | Tur dimuat ulang, kamera kembali ke awal |
| **Overlay + iframe (dipakai)** | Satu halaman untuk desktop dan HP, tur tidak tersentuh, mudah ditutup |

## Batasan yang perlu diketahui

- **Same-origin.** Halaman harus satu origin dengan tur. Itu yang membuat `postMessage` aman dan menghindari blokir
  `X-Frame-Options`/`frame-ancestors`. Untuk memuat situs lain (mis. `vote.kijbvirtualspace.com`) di overlay yang sama,
  situs itu harus mengizinkan di-frame, dan `kijbOpenTeam` perlu digeneralisasi (sekarang hanya menerima id kategori).
- **Tur tetap berjalan di belakang** (audio, animasi). Overlay tidak mem-pause tur. Bila perlu, panggil API pause tur
  (`tour.pause()` / `tour.resume()`) di `open`/`close`.
- **Cache.** `custom.css`/`custom.js` dirujuk dengan `?v=` statis di `index.htm` dan `index.html`. Naikkan nilainya setiap
  file berubah (sekarang `20261128b`). `script_general.js`/`script_mobile.js` di-cache sampai ~4 jam di Cloudflare.
- **Pages Function.** `functions/team/pdf/[[path]].js` hanya untuk PDF besar dari R2; mekanisme overlay tidak bergantung padanya.
- **Server statis sederhana** (mis. `python3 -m http.server`) cukup untuk menguji overlay, tapi tidak menjalankan Pages Functions.

## PERINGATAN: jangan edit `script_general.js` / `script_mobile.js` (watermark Academic)

Sejak TDV Player 0.2380, `lib/tdvplayer.js` memverifikasi hash SHA-256 (`"hash"`) di dalam `script_general.js` dan
`script_mobile.js`. **Satu karakter berubah setelah ekspor = validasi gagal = player memaksa watermark
"Created by 3dvista Academic" muncul** (berkedip tiap 8 detik). Ini aturan #1 di `AGENTS.md`.

Pelajaran dari kejadian nyata (28 Nov 2026): kami sempat mengganti aksi klik POI langsung di kedua file itu dengan skrip. Verifikasi
(algoritma yang sama dengan `scripts/sync-publish.ps1`) menunjukkan `hash_valid=false` untuk keduanya dan watermark muncul di staging.
Skripnya sudah dihapus. Ekspor baru 29 Nov menimpa file itu sehingga hash valid lagi, tapi sambungan POI ke `/team` ikut hilang.

**Satu-satunya cara yang benar:** set aksi **Execute JS** langsung di 3DVista Studio, ekspor, lalu jalankan
`powershell -ExecutionPolicy Bypass -File scripts\sync-publish.ps1`. Skrip itu memverifikasi `watermark=false` dan `hash_valid=true`.
`kijbOpenTeam` ada di `custom.js`, yang tidak ikut ditimpa ekspor.

## Status POI: sudah terpasang saat runtime (tanpa menyentuh berkas skrip tur)

Ekspor 29 Nov punya 6 POI "Info Red 01" di `360_Exhibition_01`, semuanya **tanpa aksi klik**. Karena `script_general.js` / `script_mobile.js`
tidak boleh diedit (hash), aksi dipasang oleh `custom.js` saat tur siap (bagian bawah file):

```js
area.bind('click', function () { window.kijbOpenTeam(podium.category); });   // lewat API player
item.set('hfov', 9.5); item.set('vfov', ...);                                 // ikon POI dibesarkan (default 6.56)
```

POI dicocokkan lewat **yaw** (toleransi 1,5 derajat), bukan id internal:

| yaw | Podium | id kategori |
|---|---|---|
| -144.47 | SMP / SMA SEDERAJAT | `smp-sma-sederajat` |
| -41.76 | BUMN / BUMD | `bumn-bumd` |
| 13.14 | KEMENTERIAN / LEMBAGA / PT | `kementrian-lembaga-pt` |
| 66.87 | PEMDA KABUPATEN | `pemda-kabupaten` |
| 112.96 | PEMDA KOTA | `pemda-kota` |
| 170.30 | PEMPROV JABAR | `pemprov-jabar` |

Label kiosk dibaca langsung di tur untuk memastikan pemetaannya. Script mobile punya POI dengan yaw yang sama, jadi kode yang sama berlaku di sana
(**belum diuji di HP sungguhan**).

Yang perlu dilakukan setelah tiap ekspor ulang:
1. Jalankan `powershell -ExecutionPolicy Bypass -File scripts\sync-publish.ps1` (memverifikasi `watermark=false`, `hash_valid=true`).
2. Cek file besar: `find public -type f -size +25M -not -path 'public/Vista/media/*'` harus kosong (batas Pages 25 MiB; ekspor ulang
   dapat mengembalikan PDF/audio asli yang besar, mis. `CTS DECK 1_en.pdf`).
3. Bila POI bergeser, console menulis `[kijb] podium POIs wired: N/6`. Perbarui `PODIUMS` di `custom.js` (cara melihat yaw ada di `team-showcase.md`).
4. Naikkan `?v=` untuk `custom.js` / `custom.css` di `index.htm` dan `index.html` (sync-publish menyamakan `index.html` dengan versi ekspor).

Mengisi aksi **Execute JS** di Studio tetap boleh sebagai cadangan; bila ada keduanya, `kijbOpenTeam` mengabaikan panggilan kedua.

## Cara menguji

```bash
cd public/Vista && python3 -m http.server 8099      # buka http://127.0.0.1:8099/
```

Tanpa mengklik POI, di console browser:

```js
window.kijbOpenTeam('pemda-kota')     // buka overlay
window.kijbCloseTeam()                // tutup
// memicu aksi klik POI yang sebenarnya:
tour._getRootPlayer()['HotspotPanoramaOverlayArea_0A29341B_1B0A_85C1_41A1_9AD7687FC6E6'].trigger('click')
```

Yang layak dicek: X, Esc, klik area gelap menutup; membuka dua kali tidak menumpuk overlay; fokus kembali ke tur;
halaman nyaman di HP (layar penuh, akordeon) dan desktop (panel melayang, detail di kanan); tidak ada tombol kembali.
Lakukan hard refresh karena cache browser menyimpan file statis.

## Peta file

| Path | Fungsi |
|---|---|
| `public/Vista/custom.js` | `kijbOpenTeam` / `kijbCloseTeam` (bagian bawah file) |
| `public/Vista/custom.css` | Gaya overlay `.kijb-team-overlay` (bagian 5) |
| `public/Vista/team/` | Halaman: `index.html`, `team.css`, `team.js`, `data/inovasi.json`, `pdf/` |
| `docs/team-showcase.md` | Status, data, TODO, keputusan desain |
