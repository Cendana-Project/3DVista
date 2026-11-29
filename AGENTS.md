# Workspace Rules — 3DVista Publish & Watermark Prevention

## 1. Jangan Pernah Mengubah `script_general.js` atau `script_mobile.js` Setelah Export
- Mulai TDV Player **`0.2380`**, `public/Vista/lib/tdvplayer.js` menjalankan verifikasi integritas (`tdv/player/parser/Sign.validate`) menggunakan SHA-256 `"hash"` di dalam `script_general.js` dan `script_mobile.js`.
- Jika `script_general.js` atau `script_mobile.js` diubah 1 karakter pun setelah export dari 3DVista Studio (misalnya patch `"loop":true` atau patch klik POI), validasi `"hash"` akan gagal (`false`) dan player otomatis memaksa `watermark` & `academicWatermark` menjadi `true` sehingga **watermark muncul**.
- Semua pengaturan seperti **audio loop** atau **aksi JS pada POI** wajib diatur langsung di dalam **3DVista Studio** sebelum publish, bukan di-patch setelah export.

## 2. Lokasi File Aktif Server
- [server.js](server.js) melayani aplikasi dari `public/Vista/` (mounted di `/3DVista` dan `/`).
- Jika hasil publish dari 3DVista Studio masuk ke root folder (`files/`, `lib/`, `locale/`, `media/`, `skin/`, `index.htm`, `script*.js`, `socialThumbnail.jpg`, `thumbnail.png`), pindahkan seluruhnya ke `public/Vista/` (hapus folder aset lama di `public/Vista/` terlebih dahulu agar tidak tercampur).

## 3. Langkah Setelah Publish Ulang dari 3DVista Studio
Jalankan script berikut dari root workspace:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\sync-publish.ps1
```

Script tersebut akan:
1. Memindahkan hasil publish terbaru dari root ke `public/Vista/` (menggantikan aset lama).
2. Merapikan judul `(Duplicated)` di `public/Vista/index.htm` dan menyamakan `?v=` serta panorama preload di `public/Vista/index.html`.
3. Memverifikasi `"watermark": false` dan validitas SHA-256 `"hash"` pada `public/Vista/script_general.js` dan `public/Vista/script_mobile.js` **tanpa mengubah kedua file tersebut**.

## 4. Aturan Otomatis untuk AI Agent
Setiap kali user memberi tahu baru selesai publish 3DVista, meminta update aset 3DVista terbaru, atau terdeteksi ribuan/10k+ perubahan file hasil publish di root (`files/`, `lib/`, `locale/`, `media/`, `skin/`, `index.htm`, `script*.js`) maupun di `public/Vista/`:
1. **Langsung jalankan** `powershell -ExecutionPolicy Bypass -File scripts\sync-publish.ps1` tanpa bertanya lagi.
2. **Jangan pernah** menjalankan patch/edit apa pun terhadap `script_general.js` atau `script_mobile.js` (termasuk patch audio loop atau patch POI).
3. Laporkan output verifikasi `watermark=false` dan `hash_valid=true` setelah selesai.
4. Setelah verifikasi berhasil (`watermark=false` dan `hash_valid=true`), langsung `git add -A`, `git commit` perubahan, dan `git push` ke branch aktif saat ini.
