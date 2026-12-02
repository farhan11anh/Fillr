# extension-core/form-autofill Specification

## Purpose
Mengotomatisasi pengisian field form secara cepat dengan data fiktif untuk mempercepat proses testing dan pengembangan bagi developer frontend.

## Requirements

### Requirement: Pencocokan URL Fleksibel & Dinamis
Sistem MUST mendukung pencocokan skenario form berdasarkan pola URL fleksibel yang mencakup parameterisasi segmen rute dinamis serta pencocokan lintas domain (domain-agnostic). Ketika URL mengandung segmen dinamis (seperti ID numerik, UUID, atau string hash), sistem harus menormalisasinya menjadi pola representatif sehingga halaman yang sama dengan ID berbeda (misal `/customer/101/edit` dan `/customer/102/edit`) dapat menggunakan skenario yang sama. Selain itu, sistem MUST menyediakan opsi pencocokan berbasis *Path & Hash* yang mengabaikan nama domain/origin agar skenario yang direkam pada lingkungan development dapat diterapkan pada lingkungan staging atau production dengan struktur rute yang identik.

#### Scenario: Mengenali halaman dengan ID rute dinamis berbeda
- **WHEN** user membuka halaman `/customer/102/edit` dan sebelumnya telah merekam form pada `/customer/101/edit`
- **THEN** sistem menormalisasi rute menjadi `/customer/:id/edit` dan memuat skenario yang cocok untuk halaman tersebut

#### Scenario: Mengisi form lintas domain dengan path identik
- **WHEN** user membuka `https://nds-dev.staging.co.id/app-rtgs-v2/#/monetary/new-rtgs` dan skenario sebelumnya direkam pada `https://nds-dev.bri.co.id/app-rtgs-v2/#/monetary/new-rtgs` dengan mode pencocokan domain-agnostic aktif
- **THEN** sistem mengenali kecocokan path & hash dan berhasil mengaktifkan skenario autofill pada halaman staging tersebut

#### Scenario: Fallback ke exact match jika pola tidak cocok
- **WHEN** user membuka halaman dengan URL spesifik yang memiliki skenario exact match
- **THEN** sistem memprioritaskan skenario exact match sebelum menggunakan pola umum (pattern match)

### Requirement: Deteksi Field Form
Sistem MUST mendeteksi elemen input, select, textarea, custom dropdown, dan komponen form lain pada DOM yang aktif di light DOM utama, di dalam Open Shadow DOM, serta di dalam seluruh frame (`<iframe>`) yang valid. Untuk framework UI seperti Quasar, elemen terluar kontrol (`.q-field`) dinormalisasi sebagai representasi 1 field. Untuk custom dropdown di luar Quasar (seperti Ant Design, MUI, React-Select, atau floating popover umum), sistem MUST mengenali trigger melalui atribut `[role="combobox"]`, `[aria-haspopup="listbox"]`, atau elemen wrapper yang memicu kemunculan menu popover. Sistem mengekstrak informasi relevan (id, name, tipe, testId, label, kind, value, modelValue, contextLabel, stableId, dan ordinal) untuk keperluan penyimpanan. Proses ekstraksi label harus diprioritaskan sebagai berikut: (1) label framework spesifik (`.q-field__label`), (2) `aria-label`/`aria-labelledby`, (3) elemen `<label>` rujukan, (4) `contextLabel` dari teks terdekat sebelumnya, dan (5) `placeholder`. Teks label harus dibersihkan dari nilai terpilih dan elemen dekoratif/ikon.

#### Scenario: Mengisi form yang dikenali
- **WHEN** user menekan tombol Fill dan elemen DOM merupakan input berjenis email
- **THEN** sistem mengisinya dengan format alamat email yang valid
- **AND** field yang tidak memiliki pola yang dikenali dibiarkan kosong

#### Scenario: Menyimpan field dropdown dengan format baru
- **WHEN** user menekan tombol "Simpan form" dan terdapat elemen dropdown
- **THEN** sistem mengekstrak dan menyimpan objek field yang memuat `kind`, `value`, `label`, `contextLabel`, `stableId`, dan `ordinal` dengan benar
- **AND** format penyimpanan lama (yang hanya memiliki `value` berupa teks label) masih dipertahankan untuk kompatibilitas

#### Scenario: Melewati form field yang tersembunyi (hidden/disabled)
- **WHEN** elemen form memiliki atribut `type="hidden"`, `disabled`, atau dirender dengan `display: none`
- **THEN** field tersebut dilewati dan tidak masuk dalam proses autofill

#### Scenario: Mendeteksi form di dalam iframe
- **WHEN** halaman web memuat form di dalam elemen `<iframe>` yang dapat diakses (scriptable)
- **THEN** sistem mengeksekusi ekstraksi dan deteksi field pada seluruh frame dokumen (`allFrames: true`)

#### Scenario: Mendeteksi elemen di dalam Open Shadow DOM
- **WHEN** komponen form dibungkus di dalam Open Shadow Root dari custom web component
- **THEN** sistem menelusuri shadow root tersebut dan mendeteksi input di dalamnya sebagai field yang dapat direkam

### Requirement: Eksekusi Autofill
Sistem SHALL mendukung trigger pengisian melalui klik tombol "Isi form" di UI ekstensi atau shortcut global. Proses pencarian elemen kandidat pada halaman dilakukan melalui mekanisme *resolver* berbasis skor bobot (scoring system) dari atribut kecocokan data tersimpan. Apabila terdapat ambiguitas kandidat, sistem akan menyelesaikannya menggunakan indikator `ordinal` posisi DOM. Untuk dropdown Quasar (`q-select`), sistem memanfaatkan jalur cepat Vue RPC atau simulasi klik popover `.q-menu`. Untuk custom dropdown non-Quasar, sistem MUST memicu interaksi klik pada trigger, memantau kemunculan menu popover/portal di `document.body` via `MutationObserver`, dan memilih item opsi yang sesuai teks target. Pengisian wajib memicu seluruh alur event asinkron interaksi secara utuh (termasuk pointerdown, mousedown, mouseup, klik, event input). Untuk elemen yang datanya dimuat secara *async*, sistem harus menunggu dan mendeteksi kondisi hilangnya spinner loading, memastikan tidak menemui status "Tidak ada data", serta menerapkan pencocokan ganda: opsi exact-match tervalidasi lalu partial-match. Semua interaksi ini diakhiri dengan verifikasi pasca-pengisian. Jika suatu dropdown atau field gagal terisi, sistem harus melewati proses tersebut dan melaporkannya ke pengguna secara spesifik tanpa menghentikan proses autofill keseluruhan.

#### Scenario: Field sudah memiliki nilai (tanpa overwrite)
- **WHEN** field input sudah memiliki teks "John Doe" dan opsi overwrite tidak aktif
- **AND** user menekan tombol Fill
- **THEN** nilai pada field tersebut tetap "John Doe"

#### Scenario: Field sudah memiliki nilai (dengan overwrite)
- **WHEN** field input sudah memiliki teks "John Doe" namun opsi overwrite dalam keadaan aktif
- **AND** user menekan tombol Fill
- **THEN** nilai pada field tersebut ditimpa dengan nama fiktif yang baru digenerate

#### Scenario: Mengisi field dengan data format lama dan baru
- **WHEN** user mengeksekusi "Isi form" dengan data lama (hanya string value tanpa properti baru) dan data baru (memiliki kelengkapan profil fingerprint)
- **THEN** sistem berhasil mengisi kedua format data dengan benar karena resolver memberikan skor dari nilai properti yang ada saja

#### Scenario: Nilai gagal dikonversi ke tipe field
- **WHEN** field mengharuskan nilai numerik namun data yang akan diisikan berupa string huruf
- **THEN** sistem mengabaikan pengisian field tersebut (graceful degradation) dan melanjutkan ke field lain

#### Scenario: Resolusi kandidat multi-elemen
- **WHEN** terdapat dua input dengan id yang sama namun posisi (ordinal) berbeda
- **THEN** mekanisme resolver memilih elemen berdasarkan kalkulasi ordinal relatif terdekat dengan urutan penyimpanan

#### Scenario: Melaporkan kegagalan pengisian spesifik
- **WHEN** suatu opsi dropdown tidak dapat ditemukan setelah batas waktu pencarian
- **THEN** field tersebut dilewati, proses dilanjutkan ke field berikutnya, dan UI menampilkan notifikasi peringatan berisi nama field murni yang gagal beserta alasan spesifiknya

#### Scenario: Mengisi universal custom dropdown via portal
- **WHEN** field yang akan diisi adalah dropdown kustom berbasis portal body (misal Ant Design atau MUI)
- **THEN** sistem memicu klik pada elemen trigger, mendeteksi elemen dropdown floating yang muncul, dan mengklik item opsi yang cocok dengan nilai target

### Requirement: Kompatibilitas Framework
Sistem MUST memancarkan serangkaian event native (input, change, blur) ke DOM elemen yang dimodifikasi, agar state internal framework modern (v-model di Vue, controlled state di React/Angular) tersinkronisasi.

#### Scenario: Trigger framework reactivity
- **WHEN** data dimasukkan ke dalam elemen input oleh script autofill
- **THEN** elemen memancarkan Event 'input' diikuti 'change' dan 'blur', menyebabkan state framework ter-update secara reaktif

### Requirement: Manajemen Profile Autofill
Sistem SHALL menyediakan kemampuan menyimpan dan memuat lebih dari satu pengaturan profile (misal: "Default", "Edge Case") di `chrome.storage.local`.

#### Scenario: Ganti profile sebelum fill
- **WHEN** user berpindah ke profil "Edge Case" pada popup sebelum menekan Fill
- **THEN** form diisi dengan pengaturan dan preferensi dari profil "Edge Case" tersebut
