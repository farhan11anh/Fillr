# Tasks

## 1. Normalisasi URL & Dynamic Route Matching

- [x] 1.1 Buat utilitas `normalizeUrlPath` di `utils/savedForm.ts` yang mengonversi segmen dinamis (angka numerik, UUID, token hash acak) menjadi `/:id`, dan tambahkan unit test pembuktian di `test/savedFormUrl.test.ts`
- [x] 1.2 Perbarui fungsi `saveFormScenarios` dan `getFormScenarios` di `utils/savedForm.ts` untuk mendukung penyimpanan dan resolusi bertingkat (Exact Match ➔ Pattern Match domain-agnostic via normalized path + hash)
- [x] 1.3 Perbarui fungsi `checkBadgeVisibility` pada `entrypoints/background.ts` dan listener tab navigation agar badge icon mendeteksi ketersediaan skenario melalui pattern matching
- [x] 1.4 Tambahkan informasi/opsi status pencocokan URL (Exact vs Pattern) pada tampilan `modes/autofill/AutofillMode.vue`

## 2. Universal Dropdown & Shadow DOM Traversal

- [x] 2.1 Buat helper `deepQuerySelectorAll` di `utils/fieldUtils.ts` untuk menelusuri elemen form yang berada di dalam *Open Shadow DOM* Web Components
- [x] 2.2 Implementasikan `UniversalDropdownAdapter` di `utils/fieldAdapters.ts` yang mengenali trigger dropdown non-Quasar (Ant Design, MUI, custom combobox) dan mengelola pemilihan opsi di floating portal popover `document.body`
- [x] 2.3 Daftarkan `UniversalDropdownAdapter` ke dalam pipeline adapter pada `utils/fieldAdapters.ts` dan buat unit test adapter di `test/fieldAdapters.test.ts`

## 3. Multi-Frame Iframe Injection & Integrasi Sistem

- [x] 3.1 Perbarui pemanggilan `browser.scripting.executeScript` pada `entrypoints/background.ts` dan `modes/autofill/AutofillMode.vue` dengan opsi `allFrames: true`
- [x] 3.2 Sesuaikan penanganan toast di `entrypoints/fillSavedForm.content.ts` agar hanya memunculkan notifikasi pada frame yang berhasil mengisi field atau frame utama (`window.top`)
- [x] 3.3 Jalankan seluruh test suite dan validasi integrasi untuk memastikan alur autofill form dinamis dan universal berfungsi stabil
