<script lang="ts" setup>
import { ref, onMounted, computed } from 'vue';
import { useModeSwitcher } from '@/composables/useModeSwitcher';
import AutofillMode from '@/modes/autofill/AutofillMode.vue';
import DevToolsMode from '@/modes/devtools/DevToolsMode.vue';
import brandMarkUrl from '@/assets/brand-mark.svg';

const { activeMode } = useModeSwitcher();
const appVersion = ref('');
const currentTheme = ref<'auto' | 'light' | 'dark'>('auto');
const isDebugMode = ref<boolean>(false);
const toastMessage = ref<string>('');

const themeLabel = computed(() => {
  if (currentTheme.value === 'dark') return 'Theme: Dark';
  if (currentTheme.value === 'light') return 'Theme: Light';
  return 'Theme: Auto';
});

const showToast = (msg: string) => {
  toastMessage.value = msg;
  setTimeout(() => {
    toastMessage.value = '';
  }, 2600);
};

const applyTheme = (theme: string) => {
  if (theme === 'light') {
    document.documentElement.classList.add('light');
    document.documentElement.classList.remove('dark');
  } else if (theme === 'dark') {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
  } else {
    document.documentElement.classList.remove('light', 'dark');
  }
};

const toggleTheme = async () => {
  const next = currentTheme.value === 'auto' ? 'dark' : (currentTheme.value === 'dark' ? 'light' : 'auto');
  currentTheme.value = next;
  applyTheme(next);
  await chrome.storage.local.set({ fillkit_theme: next });
};

const toggleDebugMode = async () => {
  isDebugMode.value = !isDebugMode.value;
  await chrome.storage.local.set({ fillkit_debug_mode: isDebugMode.value });
};

const copyDebugLogs = async () => {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;

    const logs = await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id as number, { type: 'GET_DEBUG_LOGS' }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });

    await navigator.clipboard.writeText(JSON.stringify(logs, null, 2));
    showToast('Debug logs copied');
  } catch (err: any) {
    showToast(`Copy failed: ${err.message}`);
  }
};

const exportAllData = async () => {
  try {
    const allData = await chrome.storage.local.get(null);
    const json = JSON.stringify(allData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fillrkit_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  } catch {
    alert('Failed to export backup data.');
  }
};

const importAllData = () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid JSON format.');
      }
      if (confirm('Warning: This will replace all saved Autofill scenarios with the imported backup.\n\nContinue?')) {
        await chrome.storage.local.clear();
        await chrome.storage.local.set(data);
        window.location.reload();
      }
    } catch {
      alert('Failed to read JSON file. Please check that the file is valid.');
    }
  };
  input.click();
};

onMounted(async () => {
  const manifest = chrome.runtime.getManifest();
  appVersion.value = manifest.version || '1.0.6';

  const data = await chrome.storage.local.get(['fillkit_theme', 'fillkit_debug_mode']);
  if (data.fillkit_theme) {
    currentTheme.value = data.fillkit_theme;
    applyTheme(currentTheme.value);
  }
  isDebugMode.value = Boolean(data.fillkit_debug_mode);
});
</script>

<template>
  <div class="popup-container">
    <div v-if="toastMessage" class="popup-toast" role="status">{{ toastMessage }}</div>

    <header class="header">
      <div class="top-bar">
        <div class="brand-group">
          <img :src="brandMarkUrl" alt="FillrKit mark" class="brand-mark" />
          <h1>FillrKit</h1>
          <span class="version-text">{{ appVersion }}</span>
        </div>

        <button
          class="theme-switch"
          type="button"
          @click="toggleTheme"
          :title="'Current theme: ' + currentTheme"
        >
          {{ themeLabel }}
        </button>
      </div>

      <nav class="mode-switcher" aria-label="Extension modes">
        <button
          type="button"
          :class="{ active: activeMode === 'autofill' }"
          @click="activeMode = 'autofill'"
        >
          Autofill
        </button>
        <button
          type="button"
          :class="{ active: activeMode === 'devtools' }"
          @click="activeMode = 'devtools'"
        >
          Local Storage
        </button>
      </nav>
    </header>

    <main class="content">
      <KeepAlive>
        <component :is="activeMode === 'autofill' ? AutofillMode : DevToolsMode" />
      </KeepAlive>
    </main>

    <footer class="utility-footer">
      <div class="backup-actions">
        <button type="button" class="footer-link" @click="exportAllData">Export JSON</button>
        <span class="dot" aria-hidden="true">·</span>
        <button type="button" class="footer-link" @click="importAllData">Import JSON</button>
      </div>

      <div class="debug-controls">
        <button
          v-if="isDebugMode"
          type="button"
          class="footer-link accent"
          @click="copyDebugLogs"
        >
          Copy logs
        </button>
        <button
          type="button"
          class="debug-toggle"
          role="switch"
          :aria-checked="isDebugMode"
          @click="toggleDebugMode"
        >
          <span class="debug-label">Debug</span>
          <span class="switch-track" :class="{ on: isDebugMode }">
            <span class="switch-knob"></span>
          </span>
        </button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.popup-container {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--bg);
}

.popup-toast {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--text);
  color: var(--bg);
  font-size: 11px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 6px;
  z-index: 100;
}

.header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-shrink: 0;
}

.top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.brand-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.brand-mark {
  width: 24px;
  height: 24px;
  border-radius: 5px;
  display: block;
}

.header h1 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
  color: var(--text);
  letter-spacing: -0.01em;
}

.version-text {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.theme-switch {
  background: var(--recessed);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.theme-switch:hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.mode-switcher {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  background: var(--recessed);
  padding: 3px;
  border-radius: 8px;
}

.mode-switcher button {
  border: 1px solid transparent;
  background: transparent;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
}

.mode-switcher button.active {
  background: var(--surface);
  border-color: var(--border);
  color: var(--text);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.content {
  padding: 14px 16px;
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.utility-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 16px;
  background: var(--surface);
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

.backup-actions,
.debug-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.footer-link {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.footer-link:hover {
  color: var(--text);
  text-decoration: underline;
}

.footer-link.accent {
  color: var(--accent);
}

.dot {
  color: var(--border-strong);
  font-size: 11px;
}

.debug-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: none;
  padding: 0;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 500;
}

.switch-track {
  position: relative;
  width: 28px;
  height: 16px;
  border-radius: 8px;
  background: var(--recessed);
  border: 1px solid var(--border-strong);
  display: inline-block;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.switch-track.on {
  background: var(--accent);
  border-color: var(--accent);
}

.switch-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--text-muted);
  transition: transform 0.15s ease, background-color 0.15s ease;
}

.switch-track.on .switch-knob {
  transform: translateX(12px);
  background: var(--text-on-accent);
}
</style>
