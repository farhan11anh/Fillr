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

### 1. Installation in Google Chrome (Developer Mode)

There are two ways to prepare the extension folder before loading it into Chrome: **from a release ZIP (no build required)** or **building from source**.

#### Option A: From a Release ZIP (Recommended)
1. Download the extension ZIP file from the **Releases** page (e.g., `fillr-kit-<version>-chrome.zip`).
2. Extract the ZIP file into a permanent folder on your computer (do not delete this folder after installation, as Chrome loads the extension directly from it).
3. Verify that the extracted folder contains a `manifest.json` file.

#### Option B: Build from Source Code
1. Make sure **Node.js** (v20.19+ / v22+ / v24+) is installed on your machine.
2. Clone this repository and navigate into the project directory.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Build the extension for Chrome (Manifest V3):
   ```bash
   npm run build
   ```
5. The built extension will be generated in the `.output/chrome-mv3/` directory.

> **Note (Development Mode):** To run the extension with hot-reload during development, run `npm run dev` — WXT will automatically launch a Chrome window with the extension loaded.

#### Loading the Extension into Chrome
1. Open **Google Chrome**, type the following address into the address bar, and press **Enter**:
   ```
   chrome://extensions/
   ```
2. Enable the **Developer mode** toggle in the top-right corner of the page.
3. Click the **Load unpacked** button in the top-left corner.
4. Select the extension folder:
   - If using **Option A**: select the extracted folder containing `manifest.json`.
   - If using **Option B**: select the `.output/chrome-mv3/` folder.
5. Click **Select Folder** / **Open**. **FillrKit** will now appear in your extensions list.
6. *(Optional)* For quick access, click the **Extensions** (puzzle piece) icon in the top-right Chrome toolbar and click the **Pin** icon next to **FillrKit**.

#### Updating / Reloading the Extension
Whenever there is a new code update or release:
1. Run `npm run build` again (or replace the contents of your existing folder with the newly extracted ZIP).
2. Open `chrome://extensions/`.
3. Locate the **FillrKit** card and click the **Reload** (circular arrow) icon at the bottom-right of the card.
4. Refresh the web page tab you are testing.

#### Quick Troubleshooting
- **`Manifest file is missing or unreadable` error**: Make sure you select the folder that directly contains `manifest.json` (e.g., `.output/chrome-mv3/`, not the repository root or `.output/`).
- **Extension does not run on a tab**: Ensure the page uses the `http://` or `https://` protocol (extensions cannot run on internal pages like `chrome://` or the Chrome Web Store), then refresh the page after installing.
- **Keyboard shortcut**: You can trigger quick autofill with `Ctrl+Shift+F` (Windows/Linux) or `Command+Shift+F` (macOS), and customize it at `chrome://extensions/shortcuts`.

### 2. Autofill Feature Guide
1. Open your target web application/page (must use the `http://` or `https://` protocol).
2. Manually fill out the web form as you normally would (including selecting dropdowns, checkboxes, or radio buttons).
3. Click the **FillrKit** extension icon to open the popup interface.
4. On the **Autofill** tab, click the **Record Current Fields & Values** button. The extension will automatically detect and save the inputs and values on the page.
5. Use the **Active Scenario** selector to manage multiple datasets for the same page (e.g., click **Create New** to add _Scenario 2_).
6. When you refresh the page or reopen an empty form, click **Apply Autofill** (or press the keyboard shortcut) to automatically populate all recorded fields—including complex dropdowns, cascading inputs, and toggles.
