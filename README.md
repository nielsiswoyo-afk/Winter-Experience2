# Our Christmas Wrapped 2026

Pengalaman interaktif bergaya Spotify Wrapped edisi Natal. React + Vite + Supabase.
Halaman publik di `/`, editor berpassword di `/admin`.

Setiap page punya **teks, foto atau video, dan musik sendiri**. Saat pindah page, lagu berganti dengan crossfade halus.

## 1. Setup Supabase (paket gratis cukup)

1. Buat project di [supabase.com](https://supabase.com).
2. **Tabel + bucket Storage + aturan RLS sekaligus:** buka *SQL Editor*, tempel seluruh isi `supabase/schema.sql`, lalu **Run**. Aman dijalankan berulang kali. File ini membuat:
   - tabel `site_content` dengan dua baris: `draft` (autosave dari editor) dan `live` (yang dilihat pengunjung);
   - bucket publik `media` (foto, video, musik, maks 50 MB per file);
   - aturan RLS: pengunjung hanya bisa **membaca baris `live`**; hanya user yang login yang boleh menulis konten dan mengunggah, mengganti, atau menghapus file di bucket.
3. *Authentication > Sign In / Providers > Email*: matikan **Allow new users to sign up**.
4. *Authentication > Users > Add user*: isi email dan password kuat (centang auto-confirm). Ini satu-satunya akun admin.
5. *Project Settings > API*: salin **Project URL** dan **anon public key**.
6. Cek bucket: *Storage* harus menampilkan bucket `media` bertanda *Public*. Jika batas upload terasa lebih kecil dari 50 MB, periksa *Storage > Settings > Global file size limit* (paket Free dibatasi 50 MB).

> Jika Anda sebelumnya memakai versi lama proyek ini, jalankan ulang `schema.sql` (untuk mengizinkan video) dan buka `/admin`. Konten lama (foto, lagu, surat) otomatis diubah menjadi format page yang baru. Tekan **Publish** untuk menyimpannya.

## 2. Jalankan di komputer

```
cp .env.example .env     # isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY
npm install
npm run dev              # buka http://localhost:5173/admin, login, edit, Publish
```

Tanpa `.env`, halaman publik tetap tampil dengan teks bawaan, dan `/admin` memberi tahu variabel apa yang kurang.

## 3. GitHub dan Vercel

```
git init && git add . && git commit -m "Christmas Wrapped"
git branch -M main
git remote add origin https://github.com/ANDA/winter-experience.git
git push -u origin main
```

1. vercel.com > Add New > Project > import repo (Vite terdeteksi otomatis).
2. *Environment Variables*: tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
3. Deploy, lalu bagikan link `https://<nama>.vercel.app`.

`vercel.json` mengarahkan semua path ke `index.html`, jadi `/admin` bisa dibuka langsung atau di-refresh. Domain sendiri: Vercel > Project > Settings > Domains.

## 4. Memakai editor (`/admin`)

- **Pages:** daftar di kiri. Seret atau pakai tombol ▲ ▼ untuk mengubah urutan. Tambah page dengan memilih layout lalu **Add page**. Bisa **Duplicate**, **Delete**, atau sembunyikan page tanpa menghapusnya (*Show this page to visitors*).
- **Layout:** Cover, Big number, List, Quote, Photo or video, Letter, Finale. Tiap page punya tema warna (Berry, Pine, Gold, Frost, Night) dan durasi tampil (0 = menunggu tap).
- **Foto atau video:** unggah file, atau tempel link langsung (`.jpg`, `.png`, `.webp`, `.mp4`, `.webm`). Pilih tampilan *Framed card* atau *Full screen background*. Foto otomatis diperkecil. Tanpa media, page menampilkan ornamen bola Natal.
- **Slide multi-foto (Photo collage):** setiap slide bisa berisi banyak foto di atas **kanvas grid** (misalnya 4x3 atau 6x4). Layout **Photo collage** menjadikan kanvas sebagai isi utama slide (halaman "Our little Christmas archive" bawaan memakainya), dan layout lain (Cover, Big number, List, Quote, Photo or video, Finale) bisa menampilkan foto tambahan di bawah teksnya. Layout Letter tidak menampilkan foto.
  - **Preset layout:** "1 Large + 2 Small", "4-Photo Grid", "5-Photo Collage", atau Custom, untuk menyusun cepat. Foto yang sudah ada otomatis masuk ke slot preset.
  - **Kanvas:** atur jumlah kolom (3 sampai 6), jumlah baris, bentuk sel (1:1, 4:5, 16:9), dan jarak antar foto (gap).
  - **Peletakan bebas:** tiap foto punya ukuran Small 1x1, Wide 2x1, Tall 1x2, atau Large 2x2. Seret foto ke sel kosong untuk memindahkannya, atau seret ke foto lain untuk menukar posisi. Tombol panah (Move) tersedia untuk layar sentuh. Foto tidak pernah saling menimpa; jika ukuran baru tidak muat, foto pindah otomatis ke sel kosong terdekat.
  - **Titik fokus:** Top, Center, atau Bottom, supaya bagian penting foto tidak terpotong (semua foto memakai `object-fit: cover`).
  - **Tambah foto:** **+ Add photo to slide** (file atau link, dengan caption, ukuran, dan fokus), **Upload several** untuk upload banyak foto sekaligus, atau drag file gambar langsung ke kanvas. Klik sel kosong untuk menambah foto tepat di sel itu.
  - **Kelola foto:** klik foto untuk memunculkan toolbar (ukuran, fokus, geser, edit caption, **Move to slide...**, hapus). Ikon pensil dan silang juga muncul saat kursor di atas foto.
  - **Pengunjung:** baris kosong di bagian bawah kanvas disembunyikan. Foto bisa diketuk untuk dilihat besar (lightbox), dan menggeser di atas foto tetap berpindah slide. Menambah atau menghapus slide memakai tombol **Add page** dan **Delete** seperti biasa.
- **Musik per page:** unggah file audio atau tempel link audio. Page tanpa lagu melanjutkan lagu page sebelumnya. Centang *Fade the music out* untuk menghentikan musik di page itu. Atur volume, judul, dan artis per lagu.
- **Settings:** judul situs, tanggal mulai (dipakai oleh `{days}` di teks mana pun), teks layar pembuka, auto-lanjut, lama crossfade, dan semua pengaturan salju (jumlah, kecepatan, ukuran, angin, warna, kilau emas, interaktif).
- **Mode Edit dan View:** saklar **Edit / View** di kanan atas. *Edit* adalah tempat mengatur teks, posisi dan ukuran foto, upload, musik, dan animasi. *View* membuka tampilan bersih dan interaktif seperti yang dilihat pengunjung (lengkap dengan musik dan video). Tombol **Edit** di pojok kanan atas View membawa Anda kembali ke slide yang sedang dilihat. Ponsel kecil di kanan (mode Edit) menampilkan slide yang sedang diedit, dan tombol **Play animation** memutar efek transisinya.
- **Animasi per slide (6 efek signature + acak):** kartu **Slide animation** punya tiga grup. **6 signature effects:** *Ornament Shatter Reveal* (bola Natal berkilau dengan cap dan tali turun, retak, lalu pecah jadi serpihan dan kilau sebelum teks dan foto muncul berurutan), *Frost Curtain & Warm Glow* (tirai embun terbuka, cahaya keemasan melebar), *Polaroid Scatter & Snap* (foto masuk dari arah berbeda dengan kemiringan acak lalu rapi ke posisi grid, dengan kilatan kamera), *Gift Ribbon & Box Pop* (kotak kado terbuka, pita melebar, konfeti, lalu elemen muncul dengan efek spring), *Snowfall Drift & Stagger Cascade* (salju lembut melayang, teks dan foto naik bergantian dari kiri dan kanan), dan *Spotlight Lens & Parallax Zoom* (sorotan meluas dengan zoom parallax; foto bergeser mengikuti mouse di desktop). **Random per slide:** *Surprise me* memilih salah satu dari 6 efek itu setiap slide dibuka. **Classic effects:** efek lama (Circle Reveal, Fade, Slide, Flip, Cascade, Ken Burns) tetap tersedia. **Shuffle this slide** dan **Shuffle all slides** mengacak 6 efek signature (slide bersebelahan selalu berbeda). Halaman bawaan sudah diberi efek berbeda-beda. Semua efek hanya menganimasikan `transform` dan `opacity` dengan partikel ringan (10 sampai 30 elemen) yang dilepas dari DOM setelah selesai. Jika perangkat memakai *reduce motion*, overlay dimatikan otomatis.
- **Foto interaktif:** di desktop foto sedikit miring mengikuti mouse, terangkat, dan foto lain meredup (spotlight). Di layar sentuh tidak ada tilt, hanya efek tekan, supaya tidak mengganggu geser dan gulir. Ketuk foto untuk membuka lightbox. Matikan semuanya di **Settings > Interactive photos**.
- **Autosave** ke draft setiap perubahan. **Publish** menyalin draft ke versi `live` dan menghapus file lama yang tidak dipakai lagi. **Backup** di tab Backup untuk unduh dan pulihkan.

## 5. Kontrol pengunjung

| Aksi | Cara |
| --- | --- |
| Page berikut / sebelumnya | Tap sisi kanan / kiri, geser, tombol ‹ ›, atau tombol panah di keyboard |
| Jeda cerita | Tahan layar, tombol jeda di kanan atas, atau spasi |
| Musik hidup / mati | Chip pemutar di bawah, atau tombol `M` |
| Video | Tombol play/pause dan suara di sudut video. Video mulai **muted**; menyalakan suara video otomatis meredam musik latar |

Autoplay dibatasi browser, jadi musik dimulai dari tombol **Open your Christmas gift**. Jika browser tetap menolak, chip musik berkedip dan berisi "Tap to turn on the sound".

## Catatan teknis

- **Video:** gunakan MP4 (H.264 + AAC) agar jalan di semua perangkat. File `.mov` dari iPhone kadang tidak bisa diputar di Chrome. Kompres dengan HandBrake jika lebih dari 50 MB.
- **Audio dan crossfade (termasuk iOS):** musik berjalan lewat satu `AudioContext` dengan dua deck (`GainNode` A dan B). Volume diatur dengan ramp pada `GainNode` (bukan `audio.volume`, yang diabaikan iOS Safari), dengan kurva berdaya sama sehingga tidak ada lonjakan atau penurunan volume saat lagu berganti. Konteks audio dibuat dan di-`resume()` pada ketukan pertama (tombol buka hadiah). Jika iOS menghentikannya (layar dikunci, telepon masuk, pindah tab), chip musik berubah menjadi *Tap to turn on the sound* dan ketukan berikutnya di mana saja memulihkannya. Navigasi cepat tidak pernah menumpuk lebih dari dua lagu.
- **Syarat file musik:** unggahan ke Supabase Storage otomatis memenuhi syarat (CORS terbuka). Untuk **link audio dari situs lain**, server asal harus mengirim header CORS (`Access-Control-Allow-Origin`). Jika tidak, aplikasi memakai pemutar cadangan: lagu tetap berbunyi, tetapi berganti tanpa fade di perangkat yang tidak bisa mengatur volume. Jika file rusak atau formatnya tidak didukung, chip menampilkan *This song cannot be played* dan musik tidak macet. Format paling aman: MP3 atau M4A (AAC).
- **Tombol silent iPhone:** aplikasi meminta sesi audio `playback` sehingga musik tetap terdengar walau tombol senyap aktif (iOS 16.4 ke atas). Di iOS lama, matikan mode senyap.
- **HEIC:** foto HEIC dari iPhone belum didukung browser untuk diperkecil. Ekspor sebagai JPG dulu.
- **Hak cipta:** gunakan musik yang Anda berhak pakai.
- **Privasi:** anon key memang publik dan hanya bisa membaca versi `live`. File di bucket `media` memiliki URL publik yang sulit ditebak, jadi jangan unggah apa pun yang tidak boleh dilihat pemegang link. Draft tidak terekspos.

## Peta proyek

| File | Fungsi |
| --- | --- |
| `src/main.jsx` | Entry point. `/admin*` membuka editor, selain itu halaman publik (membaca baris `live`). |
| `src/Experience.jsx` | Story Wrapped: progres bar, gesture, transisi, 7 layout page, pemutar video, preset animasi per slide, foto interaktif, lightbox, mode preview tertanam. |
| `src/audio.js` | Mesin musik: Web Audio dua deck dengan crossfade berdaya sama dan pemulihan iOS, plus pemutar `<audio>` cadangan. |
| `src/Snow.jsx` | Salju canvas yang bisa diatur, dengan kilau emas dan interaksi sentuh. |
| `src/Admin.jsx` | Login, daftar page, editor teks/media/musik, settings, preview, publish, backup. |
| `src/content.js` | Model konten v2, nilai bawaan, `merge()` dan migrasi dari versi lama. |
| `src/supabase.js` | Klien Supabase dari variabel `VITE_`, helper upload dan hapus file. |
| `src/styles.css` | Seluruh gaya: tema, tipografi, transisi, editor. |
| `supabase/schema.sql` | Tabel `site_content`, RLS, bucket `media` dan policy Storage. |
| `vercel.json` | Rewrite SPA dan header cache/keamanan. |

## Troubleshooting

- **"Save failed" atau "Publish failed":** SQL belum dijalankan, atau Anda tidak login sebagai user admin.
- **Upload ditolak:** tipe file harus JPG/PNG/WebP, MP4/WebM/MOV, atau MP3/M4A/AAC/WAV/OGG, maksimal 50 MB. Untuk file lebih besar, tempel link langsung.
- **Video atau musik dari link tidak muncul:** link harus mengarah ke file itu sendiri (bukan YouTube/Spotify) dan server asalnya harus mengizinkan hotlinking.
- **Musik tidak mulai:** tekan chip musik di bawah, atau tombol buka hadiah di awal.


## Mini-game opsional per slide (v2.8)

Di `/admin`, kartu **Mini-game** pada tiap slide punya toggle **Enable Mini-Game** dan dropdown jenis game (atau **None**). Selama game aktif, foto dan teks slide disembunyikan; setelah game selesai atau di-skip, slide terbuka dengan animasi masuk yang sudah dipilih, ditambah konfeti emas ringan. Tombol **Skip / Lihat Galeri** selalu ada. Slide yang sudah diselesaikan atau di-skip tidak memainkan game lagi sampai *Replay*.

- **Tap-to-Crack Ornament:** tap bola 4 kali. Retakan, getaran, dan glow bertambah; tap ke-4 memecahnya menjadi partikel emas.
- **Scratch Frost to Reveal:** gosok lapisan embun (`<canvas>`) dengan jari atau kursor. Di sekitar 60% sisanya meleleh. Ada tombol **Reveal All**. Memakai foto slide (media atau kolase) sebagai lapisan bawah.
- **Polaroid Puzzle / Slide Snap:** foto kolase (maks. 6) diacak dan dimiringkan; drag atau tap untuk mengembalikannya ke slot. Satu foto saja dipotong menjadi 4 keping. Slide tanpa foto melewati game ini otomatis.
- **Snowball & Gift Catch:** 30 detik, geser stocking (drag di HP, mouse atau tombol panah di laptop). Kado +1, bintang +2, es -1. Skor 10 membuka slide dan pesan rahasia (isi di kolom **Secret message**; kosongkan untuk langsung membuka slide).

Stabilitas: area game memakai `touch-action: none` dan gestur di dalamnya tidak pernah mengganti slide; auto-advance dijeda selama game; musik tidak disentuh sama sekali oleh game. Semua `requestAnimationFrame`, timer, dan listener dibersihkan saat slide berganti. Teks game ada di `GAME_TEXT` pada `src/Games.jsx`.


## Slide penutup interaktif (v2.9)

Slide terakhir otomatis ditambahkan setelah semua halaman (aktif secara bawaan; matikan atau ubah teksnya di `/admin` pada kartu **Final question slide**, sehingga juga muncul untuk konten lama yang sudah tersimpan).

1. **Pertanyaan:** "Do u enjoy this Christmas?" dengan dua tombol. **No** tidak pernah menjawab: setiap ditekan ia pindah acak ke posisi lain di dalam area slide (jarak aman 14px dari tepi, tidak menimpa tombol Yes maupun pertanyaan), sementara **Yes** membesar bertahap sampai 1,9x. **Yes** memunculkan sparkle dan konfeti, lalu beralih halus ke rating.
2. **Rating 1 sampai 10:** deretan tombol angka besar (5 kolom di HP, 10 kolom di layar lebar), angka besar sebagai indikator, bisa dengan tombol panah dan angka di keyboard. **Submit** baru aktif setelah memilih angka.
3. **Terima kasih:** pesan dengan ringkasan rating, salju lembut, dan tombol **Replay Experience** yang kembali ke slide pertama.

Rating disimpan di `localStorage` (`winter-experience:rating` untuk yang terbaru dan `winter-experience:rating:all` untuk 50 terakhir). Untuk menyambungkan ke backend, isi `ratingHooks.onSubmit` (lihat `src/rating.js`), atau dengarkan event `winter:rating` di `window`. Area slide ini tidak bisa memicu swipe ganti slide dan tidak menyentuh audio.


## Multi-Media Slide: foto dan video dalam satu galeri (v3.0)

Kartu **Media collage** di `/admin` sekarang menerima foto (JPG, PNG, WebP) dan video (MP4, WebM, MOV). Tombol **+ Add Media** membuka dialog untuk memilih file atau menempel tautan; **Upload several** dan drag-and-drop ke kanvas juga menerima keduanya. Foto dan video diperlakukan sama: ukuran 1x1, 2x1, 1x2, 2x2, pindah slot lewat drag atau tombol panah, caption, titik fokus, edit, hapus, dan kirim ke slide lain.

**Video di tampilan pengunjung**
- Atribut `muted`, `loop`, `playsInline`, `webkit-playsinline` dan `preload="metadata"`, jadi Safari iOS tidak memaksa layar penuh. `object-fit: cover` dan fokus tile menjaga proporsi.
- Video baru diputar setelah animasi masuk tile selesai (bola Natal pecah, tirai embun, dan lainnya), hanya saat slide aktif dan tile terlihat di layar. Maksimal 4 video diputar bersamaan; sisanya menunggu di frame pertama.
- Video berhenti dan dilepas dari memori saat slide berganti, atau saat lightbox, jeda cerita, atau tab tersembunyi.
- Badge kecil bergambar play dengan durasi di pojok tile membedakan video dari foto.
- Klik tile video membuka **lightbox**: Play/Pause, seek bar, waktu, dan Mute/Unmute. Video mulai senyap (agar autoplay diizinkan). Saat suara dinyalakan, musik latar turun halus (sekitar 0,5 detik); saat dimute, dijeda, atau lightbox ditutup, musik naik kembali perlahan (sekitar 1,6 detik). Mesin audio tidak di-reset.

**Penyimpanan dan ukuran file**
- File yang diunggah masuk ke bucket Supabase `media` (batas 50 MB), bukan `localStorage`. Video yang diunggah otomatis diberi gambar poster dan durasi.
- Video di atas 50 MB ditolak dengan pesan jelas; di atas 20 MB diberi peringatan soal data seluler. Untuk video besar, host di Cloudinary, Supabase Storage atau Firebase Storage, lalu tempel tautan langsung (.mp4/.webm/.mov). Tautan halaman seperti YouTube, Vimeo atau Google Drive ditolak karena tidak bisa diputar di `<video>`, dan tautan video diperiksa dulu apakah bisa dimuat.
- Untuk menyambungkan uploader lain, isi `storageHooks.upload` (lihat `src/storage.js`). File yang lewat hook tidak dihapus otomatis oleh aplikasi.
