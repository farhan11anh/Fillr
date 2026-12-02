<p align="center">
  <img src="./public/icon/128.png" alt="FillrKit" width="72" height="72" />
</p>

<h1 align="center">FillrKit</h1>

<p align="center">
  Chrome extension (Manifest V3) for recording, managing, and replaying complex web forms and transferring Local Storage across browser tabs.
</p>

---

## Overview

FillrKit is built for developers and QA engineers who repeatedly test multi-step, dynamic, and framework-heavy web forms (including SPAs, Quasar Framework, Ant Design, Material UI, React Select, and native HTML). Instead of relying on simple value injection, FillrKit replays real user interactions, waits for asynchronous API inquiries to finish, and handles confirmation dialogs without manual intervention.

## Key Capabilities

- **Universal Form Recording & Autofill**: Supports native HTML inputs, Shadow DOM, iframes, ARIA comboboxes, and framework-specific widgets (`q-select`, `q-input`, `q-radio`, `q-checkbox`, `q-btn-toggle`, `q-tab`, Ant Design, MUI, React Select).
- **Smart URL & Cross-Environment Matching**: Normalizes dynamic path segments (e.g., `/customer/101/edit` matches `/customer/102/edit`) and recognizes saved scenarios across different hosts sharing the same route and hash (e.g., dev vs. staging).
- **Async Inquiry & Cascading Field Support**:
  - Automatically pauses while page loading overlays (`.q-loading`, `.q-spinner`, `[aria-busy="true"]`) are active.
  - Queries searchable autocomplete dropdowns using the leading code token (e.g., typing `10210` for `10210 - BENDUNGAN HILIR`), then selects the exact full-value match from the returned options.
  - Uses multi-pass retries (up to 3 passes) to populate dependent fields that unlock after earlier selections.
- **Page Modal Memory**: Detects confirmation modals on the page, pauses with a warning toast on the first run to learn which action button you click, and automatically clicks that action on subsequent autofill runs.
- **In-Page Feedback & Error Recovery**: Displays a non-blocking progress toast while running and a persistent actionable popup with a one-click **Retry Failed** action if an inquiry fails after 3 retries.
- **Multi-Scenario Management & Backup**: Save multiple test datasets per route (e.g., standard flow, proxy flow, edge cases) and export or import all scenarios as JSON.
- **Local Storage Transfer**: Copy tokens, session keys, and configuration directly between open browser tabs, or export/import a single tab's `localStorage` as JSON.
- **Light & Dark Theme**: Full support for Light, Dark, and System Auto themes across both the extension popup and in-page overlays.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Extension Framework | [WXT](https://wxt.dev/) (Manifest V3) |
| Popup UI | Vue 3 + TypeScript |
| Bundler | Vite |
| Testing | Vitest + jsdom |
| Storage | Chrome Storage Local API |

## Installation

### Option 1: From GitHub Releases (Recommended)

No Node.js installation is required.

1. Download the latest `fillr-kit-<version>-chrome.zip` asset from the [Releases](../../releases) page.
   *(Do not download "Source code (zip)", as it does not contain the compiled extension.)*
2. Extract the archive to a permanent folder on your machine. Do not delete this folder after loading, as Chrome reads the extension directly from it.
3. Confirm the extracted folder contains `manifest.json`.
4. Follow [Load into Google Chrome](#load-into-google-chrome) below.

### Option 2: Build from Source

Requires **Node.js 20.19+, 22.12+, or 24+**.

```bash
git clone https://github.com/farhan11anh/Fillr.git
cd Fillr
npm install
npm run build
```

The production bundle will be generated at `.output/chrome-mv3/`.

### Load into Google Chrome

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** in the top-left corner.
4. Select your extracted release folder (Option 1) or `.output/chrome-mv3/` (Option 2).
5. *(Optional)* Click the Chrome **Extensions** toolbar button and pin **FillrKit** for quick access.

### Updating the Extension

1. Run `npm run build` (or overwrite your existing folder with the newly extracted release ZIP).
2. Open `chrome://extensions/` and click the **Reload** icon on the **FillrKit** card.
3. Refresh any open target tabs.

## Usage Guide

### Autofill Mode

1. Open your target web application (`http://` or `https://`).
2. Fill out the form manually once.
3. Open **FillrKit** and click **Record Current Form** to capture the current field values and selectors.
4. Use **Active Scenario** (`New`, `Rename`, `Delete`) to organize multiple datasets for the same route.
5. On a fresh form, click **Apply Autofill** or press the keyboard shortcut (`Ctrl+Shift+F` on Windows/Linux, `Cmd+Shift+F` on macOS).
6. Use **Export JSON** / **Import JSON** in the footer to back up or migrate all scenarios across machines.

### Local Storage Transfer Mode

1. Switch to the **Local Storage** tab in the FillrKit header.
2. Select a **Source Tab** and a **Target Tab**.
3. Click **Start Transfer** to clear target storage, reload the target tab, inject the copied keys, and finalize synchronization.
4. Alternatively, use **Export JSON** or **Import JSON** beside each tab selector to save or load `localStorage` via files.

## Development & Release Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start WXT in development mode with live reload |
| `npm run build` | Build production Chrome MV3 bundle into `.output/chrome-mv3/` |
| `npm run zip` | Build and package `.output/fillr-kit-<version>-chrome.zip` |
| `npm test` | Run the Vitest unit test suite |

### Automated Releases

Version metadata is managed in a single place: `package.json` (`wxt.config.ts` reads `version` directly from it).

To publish a new release:

1. Update `"version"` in `package.json` and commit your changes.
2. Push a version tag starting with `v`:
   ```bash
   git tag v1.0.8
   git push origin v1.0.8
   ```
3. The GitHub Actions workflow (`.github/workflows/release.yml`) automatically runs tests, builds the ZIP with `npm run zip`, creates the GitHub Release, and attaches `fillr-kit-<version>-chrome.zip`.

## Troubleshooting

- **`Manifest file is missing or unreadable`**: Select the directory that directly contains `manifest.json` (`.output/chrome-mv3/`), not the repository root or `.output/`.
- **Extension does not trigger on a tab**: Chrome restricts extensions on internal URLs (`chrome://`, Chrome Web Store). Test on `http://` or `https://` pages and refresh the tab after reloading the extension.
- **Customizing the keyboard shortcut**: Visit `chrome://extensions/shortcuts` to remap the **FillrKit** autofill shortcut.
- **Debugging a stubborn field**: Enable the **Debug** switch in the popup footer, run autofill, and click **Copy logs** to inspect field resolution and adapter timings.

## Author

**Farhan** ([@farhan11anh](https://github.com/farhan11anh))
