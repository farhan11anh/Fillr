# Design

## Context

Lihat `proposal.md` untuk latar belakang permasalahan. Saat ini FillrKit mengelola skenario form per URL menggunakan kunci tunggal `fillkit_saved_form_${origin}${pathname}${hash}`. Selain itu, eksekusi content script (`extractForm` dan `fillSavedForm`) hanya berjalan pada frame utama (`allFrames: false`), dan deteksi dropdown kustom masih terbatas pada Quasar (`.q-select`) dan native `<select>`.

## Goals / Non-Goals

**Goals:**
- Menormalisasi URL dengan segmen rute dinamis (`/customer/101/edit` ➔ `/customer/:id/edit`) sehingga skenario form dapat dibagikan lintas entitas/ID.
- Menyediakan resolusi skenario bertingkat (*hierarchical fallback*): mengecek *Exact Match* terlebih dahulu, kemudian *Domain-Agnostic Pattern Match* (`${normalizedPath}${hash}`).
- Menginjeksi content script ke seluruh subframe yang dapat diakses (`allFrames: true`) agar form di dalam `<iframe>` ikut terekam dan terisi.
- Mengimplementasikan `UniversalDropdownAdapter` untuk mendeteksi trigger dropdown kustom non-Quasar dan memilih opsi di popover portal (`document.body`).
- Mendukung penelusuran elemen input di dalam *Open Shadow DOM*.

**Non-Goals:**
- Menembus *Closed Shadow DOM* (dibatasi oleh spesifikasi keamanan browser web components).
- Mengotomatisasi bypass CAPTCHA, reCAPTCHA, atau field verifikasi OTP/SMS.
- Menuliskan nilai ke `<input type="file">` karena pembatasan sandbox browser security.

## Decisions

### 1. Struktur Kunci Storage & Algoritma Normalisasi Rute
- **Keputusan**:
  - Membuat fungsi utilitas `normalizeUrlPath(pathname: string)` yang mengganti segmen dinamis (angka numerik `/123/`, UUID `/550e8400-.../`, atau token hash panjang) menjadi token standar `/:id`.
  - Mengatur penyimpanan skenario form dengan metadata scope:
    - Kunci Exact: `fillkit_saved_form_${origin}${pathname}${hash}`
    - Kunci Pattern (Domain-Agnostic): `fillkit_pattern_${normalizedPath}${hash}`
  - Saat pembacaan skenario (`getFormScenarios` / `fillSavedForm`), sistem melakukan pencarian berjenjang:
    1. Cari Exact Match berdasarkan origin + pathname + hash.
    2. Jika tidak ditemukan, cari Pattern Match berdasarkan normalizedPath + hash.
- **Alternatif yang Dipertimbangkan**:
  - *Regex manual per user*: Terlalu rumit untuk pengguna biasa. Algoritma otomatis dengan fallback lebih seamless.

### 2. Multi-Frame Ingestion (`allFrames: true`)
- **Keputusan**:
  - Mengubah target injeksi di `background.ts` dan `AutofillMode.vue`:
    ```ts
    await browser.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['/content-scripts/fillSavedForm.js']
    });
    ```
  - Pada `fillSavedForm.content.ts`, tambahkan proteksi tampilan toast: hanya frame yang benar-benar mengisi field atau `window.top` yang menampilkan notifikasi toast agar tidak terjadi penumpukan toast ganda di layar.
- **Alternatif yang Dipertimbangkan**:
  - Hanya frame teratas: Gagal menangani form enterprise dan micro-frontend yang dibungkus iframe.

### 3. Universal Dropdown Adapter (`UniversalDropdownAdapter`)
- **Keputusan**:
  - Membuat adapter baru `UniversalDropdownAdapter` yang diletakkan dalam pipeline adapter (`fieldAdapters.ts`).
  - **Deteksi**: Mengenali elemen trigger yang memiliki atribut `aria-haspopup="listbox"`, `role="combobox"`, atau kelas wrapper populer (`.ant-select-selector`, `.MuiSelect-select`, `.select__control`).
  - **Mekanisme Tulis (Write)**:
    1. Dispatch rangkaian event klik pada trigger (`pointerdown`, `mousedown`, `click`) untuk membuka popover.
    2. Menunggu popover portal muncul di `document.body` (elemen dengan z-index tinggi, `role="listbox"`, atau popover container).
    3. Mencari elemen opsi (`[role="option"]`, `.ant-select-item-option`, `.MuiMenuItem-root`, atau elemen dengan teks yang cocok).
    4. Mengklik opsi target dan memverifikasi penutupan popover.
- **Alternatif yang Dipertimbangkan**:
  - Membuat adapter terpisah untuk setiap library (AntDAdapter, MuiAdapter, dll): Menyebabkan ukuran bundle membengkak dan sulit dirawat. Pendekatan universal berbasis pola floating portal lebih resilien.

### 4. Deep DOM Traversal (Open Shadow DOM)
- **Keputusan**:
  - Mengimplementasikan helper `deepQuerySelectorAll(selector, root = document)` yang menelusuri `root.shadowRoot` secara rekursif jika `shadowRoot` berstatus `open`.
  - Fungsi ini digunakan saat pengumpulan kandidat input di `extractFormFields` dan `getElement`.

## Risks / Trade-offs

- **[Risk] Pola URL yang terlalu agresif menormalisasi segmen non-ID**
  - *Mitigasi*: Normalisasi hanya menargetkan segmen murni numerik (`^\d+$`), UUID v4 regex, atau hex string > 16 karakter. Kata-kata deskriptif (misal `/edit`, `/create`, `/detail`) tetap dipertahankan.
- **[Risk] Multiple Iframe memunculkan banyak Toast**
  - *Mitigasi*: Cek `filledCount > 0` sebelum menampilkan toast di dalam frame, atau batasi toast utama hanya pada `window.self === window.top`.
- **[Risk] Popover Dropdown Portal tidak sengaja menutup saat diklik**
  - *Mitigasi*: Gunakan event sequence lengkap (`pointerdown` ➔ `mousedown` ➔ `mouseup` ➔ `click`) dengan delay kecil (50-100ms) untuk memastikan event listener library UI menangkapnya.
