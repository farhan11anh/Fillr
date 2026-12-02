<p align="center">
  <img src="./docs/readme-hero.svg" alt="FillrKit Hero Banner" width="100%" />
</p>

<p align="center">
  <strong>FillrKit</strong> is a Manifest V3 Chrome extension for recording and replaying complex SPA forms and transferring <code>localStorage</code> across open browser tabs, with zero external servers or telemetry.
</p>

---

## Why FillrKit?

Standard browser autofill and basic form-filler extensions assume static `<input>` elements on static URLs. Modern enterprise SPAs break those assumptions: dropdowns render inside `<body>` portals, fields stay `disabled` until an upstream API inquiry finishes, autocomplete inputs expect a leading code prefix instead of the full formatted label, and confirmation modals block interaction mid-flow.

FillrKit is built specifically for that real-world behavior.

| Capability | FillrKit | Standard Browser Autofill / Basic Fillers |
| --- | --- | --- |
| **Framework Widgets** | Native HTML, Quasar (`q-select`, `q-input`, `q-radio`, `q-checkbox`, `q-btn-toggle`, `q-tab`), Ant Design, MUI, React Select, ARIA comboboxes | Basic `<input>`, `<textarea>`, `<select>` only |
| **Async Inquiry & Loading** | Detects `.q-loading`, `.q-spinner`, and `[aria-busy="true"]` and pauses up to 15s before continuing | Fires all inputs immediately; values get overwritten or fail |
| **Leading-Code Autocomplete** | Types the leading code token (e.g., `10210`) to trigger backend search, then selects the exact full-value option (`10210 - BENDUNGAN HILIR`) | Types full formatted label, returning zero API results |
| **Cascading / Locked Fields** | Multi-pass execution (up to 3 passes) retries fields once upstream selections unlock them | Skips disabled fields permanently |
| **Confirmation Modals** | Pauses with a warning toast, learns which button you click, and auto-clicks it on the next run | Unaware of modals; fails or stalls |
| **Dynamic & Cross-Env URLs** | Normalizes numeric/UUID path IDs (`/customer/:id/edit`) and matches routes across different hosts (dev vs. staging) | Exact URL string match only |
| **Shadow DOM & Iframes** | Recursively pierces open Shadow Roots and executes across all frames | Top-level light DOM only |
| **Local Storage Transfer** | Copies `localStorage` directly between open tabs or exports/imports per-tab JSON | Not supported |

---

## Architecture

<p align="center">
  <img src="./docs/readme-architecture.svg" alt="FillrKit Execution Architecture" width="100%" />
</p>

FillrKit separates UI state, DOM traversal, and framework model access into four focused layers:

1. **Popup & Local Storage (`entrypoints/popup/`, `utils/savedForm.ts`)**: A Vue 3 popup managing multi-scenario datasets per normalized route in `chrome.storage.local`, plus global JSON backup and tab-to-tab `localStorage` transfer.
2. **Field Resolution (`utils/fieldUtils.ts`, `entrypoints/extractForm.content.ts`)**: Traverses light DOM, open Shadow Roots, and iframes via `deepQuerySelectorAll`, scoring candidates with a writable-first resolver (prioritizing editable controls over duplicate `readonly` / `disabled` fields).
3. **Field Adapters & MAIN World RPC (`utils/fieldAdapters.ts`, `entrypoints/vueHelper.content.ts`)**: Pairs DOM interaction sequences with a lightweight `MAIN`-world RPC bridge (`GET_MODEL`, `SET_MODEL`, `SHOW_POPUP`) so Vue/Quasar reactive models and masks stay synchronized.
4. **Runtime Guards (`utils/pageState.ts`, `utils/inPageFeedback.ts`, `entrypoints/fillSavedForm.content.ts`)**: Coordinates `waitForPageIdle()`, 3-pass retry for locked fields, confirmation modal auto-click memory, and isolated Shadow DOM feedback overlays (non-blocking progress toasts and persistent actionable error popups).

---

## Quick Start

### Option A: Install from GitHub Releases (Recommended)

No Node.js installation is required.

1. Download `fillr-kit-<version>-chrome.zip` from the [Releases](../../releases) page.
   *(Do not download "Source code (zip)", as it does not contain the compiled extension.)*
2. Extract the ZIP into a permanent folder on your computer. Keep this folder in place after loading, because Chrome reads the extension directly from it.
3. Confirm `manifest.json` is inside the extracted folder.
4. Load it in Chrome using the steps below.

### Option B: Build from Source

Requires **Node.js 20.19+, 22.12+, or 24+**.

```bash
git clone https://github.com/farhan11anh/Fillr.git
cd Fillr
npm install
npm run build
```

The compiled Manifest V3 bundle is written to `.output/chrome-mv3/`.

### Load into Google Chrome

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** in the top-left corner.
4. Select your extracted release folder (Option A) or `.output/chrome-mv3/` (Option B).
5. *(Optional)* Pin **FillrKit** from the Chrome toolbar Extensions menu for single-click access.

---

## Usage

### 1. Autofill Mode

1. Open your target web application (`http://` or `https://`).
2. Fill out the form manually once.
3. Open **FillrKit** and click **Record Current Form** to capture all filled fields and their resilient selectors.
4. Use **Active Scenario** (`New`, `Rename`, `Delete`) to store multiple datasets for the same route (e.g., standard transaction, proxy flow, edge cases).
5. On an empty form, click **Apply Autofill** or press `Ctrl+Shift+F` (Windows/Linux) / `Cmd+Shift+F` (macOS).
6. If a confirmation modal appears for the first time, FillrKit pauses with an amber **PAUSED** warning toast. Click your desired modal action once; FillrKit remembers it for the active scenario and auto-clicks it on subsequent runs.
7. Use **Export JSON** and **Import JSON** in the popup footer to back up or move all scenarios across machines.

### 2. Local Storage Transfer Mode

1. Switch to the **Local Storage** tab in the FillrKit header.
2. Choose a **Source Tab** and a **Target Tab**.
3. Click **Start Transfer** to run the 4-step pipeline: clear target storage, reload target tab, inject copied keys, and finalize sync.
4. Use **Export JSON** or **Import JSON** next to each tab selector for file-based session transfer.

---

## Privacy & Local-Only Design

- **Zero external servers**: All recorded scenarios, modal actions, and theme preferences stay strictly inside `chrome.storage.local` on your device.
- **Password exclusion**: `input[type="password"]` fields are always skipped during recording.
- **Redacted debug logs**: When Debug mode is enabled in the footer, sensitive values are redacted before logs can be copied.

---

## Development, Testing & Releases

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start WXT in development mode with live reload |
| `npm run build` | Build production Chrome MV3 bundle to `.output/chrome-mv3/` |
| `npm run zip` | Build and package `.output/fillr-kit-<version>-chrome.zip` |
| `npm test` | Run the Vitest unit test suite (35 tests across 5 suites) |

### Automated GitHub Releases

Version metadata is managed in one place: `package.json` (`wxt.config.ts` imports `version` directly from it).

```bash
# 1. Bump "version" in package.json and commit
# 2. Push a v* tag to trigger .github/workflows/release.yml
git tag v1.0.8
git push origin v1.0.8
```

GitHub Actions automatically runs `npm test`, builds the archive via `npm run zip`, creates the GitHub Release with generated notes, and attaches `fillr-kit-<version>-chrome.zip`.

---

## Troubleshooting

- **`Manifest file is missing or unreadable`**: Select the directory containing `manifest.json` (`.output/chrome-mv3/`), not the repository root or `.output/`.
- **Extension does not run on a page**: Chrome blocks extensions on `chrome://` and Chrome Web Store URLs. Refresh the target `http://` or `https://` tab after installing or reloading.
- **Remapping the keyboard shortcut**: Open `chrome://extensions/shortcuts` to customize the **FillrKit** autofill shortcut.
- **Diagnosing a tricky form field**: Toggle **Debug** in the popup footer, run autofill, and click **Copy logs** to inspect candidate scoring, adapter selection, and inquiry wait timings.

---

## Author

**Farhan** ([@farhan11anh](https://github.com/farhan11anh))
