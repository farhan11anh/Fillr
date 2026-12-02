# Proposal

## Why

Saat ini fitur autofill pada FillrKit menyimpan skenario form secara kaku (*exact match*) berdasarkan URL penuh (`origin + pathname + hash`). Hal ini menyebabkan dua kendala besar dalam pengujian aplikasi web modern:
1. Halaman dengan parameter rute dinamis (seperti `/customer/101/edit` vs `/customer/102/edit`) dianggap sebagai URL yang berbeda sehingga data tersimpan tidak dapat dikenali.
2. Form yang sama di berbagai environment (misalnya `https://nds-dev.bri.co.id/app-rtgs-v2/#/monetary/new-rtgs` vs `https://nds-dev.staging.co.id/app-rtgs-v2/#/monetary/new-rtgs`) tidak saling mengenali data skenario.
3. Fitur autofill saat ini sangat terspesialisasi pada komponen Quasar (`.q-select`, `.q-radio`, `.q-checkbox`) dan light DOM halaman utama saja. Dropdown kustom di luar Quasar (Ant Design, MUI, custom floating portal), elemen di dalam iframe (`<iframe>`), dan shadow DOM belum dapat terekam dan terisi secara universal.

Perubahan ini diperlukan agar FillrKit dapat mengenali skenario form secara fleksibel lintas domain dan rute dinamis, serta mampu merekam dan mengisi form secara universal di framework manapun.

## What Changes

- **Normalisasi URL & Dynamic Route Matching**:
  - Menambahkan algoritma normalisasi path yang otomatis mengenali segmen dinamis (angka numerik, UUID, token acak) menjadi token parameter (misal `/customer/:id/edit`).
  - Menambahkan strategi pencocokan *Domain-Agnostic* (mencocokkan berdasarkan `pathname + hash`) sehingga skenario yang direkam di dev environment otomatis dapat diterapkan di staging atau localhost.
  - Menyediakan opsi konfigurasi scope pencocokan pada UI popup (*Exact URL* vs *Domain-Agnostic / Path Pattern*).
- **Universal Form Detection & Filling**:
  - Menambahkan dukungan eksekusi di seluruh frame (`allFrames: true`) pada `browser.scripting.executeScript` agar form di dalam `<iframe>` (misal embed form perbankan atau micro-frontend) dapat terekam dan terisi otomatis.
  - Menambahkan *Universal Popover/Dropdown Adapter* yang mengenali trigger dropdown berbasis atribut umum (`aria-haspopup`, `role="combobox"`, class selector populer) dan mendeteksi popover portal di `document.body`.
  - Menambahkan kemampuan traversal ke *Open Shadow DOM* untuk mendeteksi elemen input di dalam Web Components kustom.
- **Backward Compatibility**:
  - Tetap mempertahankan fallback untuk key storage lama (`fillkit_saved_form_${origin}${pathname}${hash}`).

## Capabilities

### New Capabilities
<!-- None -->

### Modified Capabilities
- `extension-core/form-autofill`:
  - Penambahan requirement "Pencocokan URL Fleksibel & Dinamis" untuk mendukung parameterisasi path dan domain-agnostic matching.
  - Modifikasi requirement "Deteksi Field Form" dan "Eksekusi Autofill" untuk mencakup universal dropdown detection, multi-frame iframe traversal, dan shadow DOM support.

## Impact

- **Affected Code**:
  - `entrypoints/background.ts`: Penambahan `allFrames: true` dan pembaruan badge check untuk mencocokkan pattern URL.
  - `utils/savedForm.ts`: Pembaruan skema key storage, generator key pattern, dan fungsi pencarian skenario yang mendukung fallback match.
  - `utils/fieldAdapters.ts`: Penambahan `UniversalDropdownAdapter` dan peningkatan `defaultInputAdapter` / `scoreResolver`.
  - `entrypoints/fillSavedForm.content.ts` & `entrypoints/extractForm.content.ts`: Penyesuaian deteksi form di frame/shadow DOM dan matching URL.
  - `modes/autofill/AutofillMode.vue`: Opsi UI untuk melihat / memilih scope URL matching.
- **Dependencies**: Tidak memerlukan dependensi npm baru (tetap memanfaatkan WXT native APIs dan DOM traversal murni).
