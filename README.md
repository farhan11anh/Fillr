# FillrKit

FillrKit is a cutting-edge Google Chrome extension designed specifically to streamline the development and testing process of web applications (especially SPAs and Quasar Framework-based apps). This extension provides two main features: a smart **Multi-Scenario Autofill** and **Dev Tools** integration.

Built with a focus on speed and compatibility, FillrKit can record form states in real-time and refill them with just a single click—even for complex UI components such as Cascading Dropdowns, Custom Selects, and Toggle Buttons.

---

## 👨‍💻 Author

**Farhan** ([@farhan11anh](https://github.com/farhan11anh))
- GitHub: [https://github.com/farhan11anh](https://github.com/farhan11anh)

---

## 🚀 Key Features

- **Smart Record & Autofill**: Instantly record form states (values) and execute autofill in your subsequent testing sessions.
- **Multi-Scenario**: Save multiple different autofill datasets (e.g., Success Scenario, Reject Scenario, etc.) for the same web page.
- **Complex UI Support**: Equipped with smart adapters capable of penetrating and handling complex inputs native to UI frameworks like Quasar (cascading `q-select`, `q-radio`, `q-btn-toggle`). Includes a "patient" system (Race Condition handler) that waits for additional or cascading forms to appear before filling them.
- **Storage Management**: Direct manipulation and copying of Local Storage data within the Dev Tools tab.
- **Dynamic Theme**: Full support for both Dark Mode and Light Mode.

---

## 🛠 Tech Stack

This extension is built on a modern web stack that guarantees high performance:

- **[WXT](https://wxt.dev/)**: A Next-Gen framework for Browser Extension development with full Manifest V3 support.
- **[Vue 3](https://vuejs.org/)**: A reactive UI framework powering the Popup interface.
- **[Vite](https://vitejs.dev/)**: A lightning-fast build tool that handles ecosystem bundling.
- **TypeScript**: Ensures the codebase is type-safe and free from hidden bugs.
- **Chrome Storage API**: Persistent scenario storage safely kept in the browser's local memory.

---

## 📖 Usage Guide

### 1. Pemasangan di Google Chrome (Developer Mode)

Ada dua cara menyiapkan folder ekstensi sebelum dipasang ke Chrome: **dari file ZIP (tanpa build)** atau **dari source code**.

#### Opsi A: Dari File ZIP (Rilis / Distribusi)
1. Unduh file ZIP ekstensi (misalnya `chrome-mv3.zip`).
2. Ekstrak file ZIP tersebut ke folder permanen di komputer Anda (jangan dihapus setelah dipasang, karena Chrome membaca file langsung dari folder ini).
3. Pastikan di dalam folder hasil ekstrak terdapat file `manifest.json`.

#### Opsi B: Build dari Source Code
1. Pastikan **Node.js** sudah terpasang di komputer Anda.
2. Clone repositori ini lalu masuk ke direktori proyek.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Jalankan build untuk Chrome (Manifest V3):
   ```bash
   npm run build
   ```
5. Hasil build akan tersedia di folder `.output/chrome-mv3/`.

> **Catatan (Mode Pengembangan):** Jika ingin menjalankan ekstensi dengan hot-reload saat development, cukup jalankan `npm run dev` — WXT akan otomatis membuka jendela Chrome dengan ekstensi terpasang.

#### Langkah Pemasangan di Chrome
1. Buka **Google Chrome**, lalu ketik alamat berikut di address bar dan tekan **Enter**:
   ```
   chrome://extensions/
   ```
2. Aktifkan toggle **Developer mode** (Mode pengembang) di pojok kanan atas halaman.
3. Klik tombol **Load unpacked** (Muat yang belum dibuka paketnya) yang muncul di pojok kiri atas.
4. Pilih folder ekstensi:
   - Jika memakai **Opsi A**: pilih folder hasil ekstrak yang berisi `manifest.json`.
   - Jika memakai **Opsi B**: pilih folder `.output/chrome-mv3/`.
5. Klik **Select Folder** / **Open**. Ekstensi **FillrKit** kini akan muncul di daftar ekstensi.
6. *(Opsional)* Agar mudah diakses, klik ikon **Extensions** (puzzle) di pojok kanan atas toolbar Chrome, lalu klik ikon **Pin** di sebelah **FillrKit**.

#### Cara Update / Reload Ekstensi
Jika ada pembaruan kode atau versi baru:
1. Lakukan `npm run build` ulang (atau timpa isi folder lama dengan hasil ekstrak ZIP terbaru).
2. Buka kembali `chrome://extensions/`.
3. Cari kartu **FillrKit**, lalu klik ikon **Reload** (panah melingkar) di kanan bawah kartu ekstensi.
4. Refresh tab halaman web yang sedang Anda uji.

#### Troubleshooting Singkat
- **Error `Manifest file is missing or unreadable`**: Pastikan Anda memilih folder yang langsung berisi `manifest.json` (contohnya `.output/chrome-mv3/`, bukan folder root proyek atau folder `.output/`).
- **Ekstensi tidak bekerja di tab tertentu**: Pastikan halaman menggunakan protokol `http://` atau `https://` (ekstensi tidak berjalan di halaman internal seperti `chrome://` atau Chrome Web Store), lalu refresh halaman setelah pemasangan.
- **Shortcut keyboard**: Anda dapat memicu autofill cepat dengan `Ctrl+Shift+F` (Windows/Linux) atau `Command+Shift+F` (macOS), dan menyesuaikannya di `chrome://extensions/shortcuts`.

### 2. Autofill Feature Guide
1. Open your testing application/web page (must be on the `http://` or `https://` protocol).
2. Manually fill out the web form as you normally would (including selecting dropdowns or radio buttons).
3. Click the **FillrKit** extension icon to open the interface.
4. On the Autofill tab, click the **"Rekam Field & Value Saat Ini"** (Record Current Fields & Values) button. The extension will automatically recognize the names and locations of all inputs on the screen.
5. Use the **"Skenario Aktif"** (Active Scenario) feature to separate data if you are testing a different flow. (e.g., click "Buat Baru" to create _Scenario 2_).
6. When you refresh the page or reopen an empty form page, click the **"Terapkan Autofill"** (Apply Autofill) button and watch all fields automatically fill themselves (including complex dropdown options which will open and click themselves automatically).
