<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { getFormScenarios, saveFormScenarios, normalizeUrlPath, normalizeUrlHash } from '@/utils/savedForm';
import type { SavedFormField, ScenarioStore, Scenario } from '@/utils/savedForm';

const currentUrl = ref<{origin: string, pathname: string, hash: string} | null>(null);
const store = ref<ScenarioStore | null>(null);

const urlPattern = computed(() => {
  if (!currentUrl.value) return '';
  return normalizeUrlPath(currentUrl.value.pathname) + normalizeUrlHash(currentUrl.value.hash);
});

const editingFieldIndex = ref<number | null>(null);
const editValue = ref<string>('');
const isDebugMode = ref<boolean>(false);
const showCopyToast = ref<boolean>(false);

const activeScenario = computed(() => {
  if (!store.value) return null;
  return store.value.scenarios.find(s => s.id === store.value?.activeScenarioId) || store.value.scenarios[0];
});

const savedFields = computed(() => {
  return activeScenario.value ? activeScenario.value.fields : [];
});

onMounted(async () => {
  const debugData = await chrome.storage.local.get(['fillkit_debug_mode']);
  isDebugMode.value = debugData.fillkit_debug_mode || false;
  
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url && tab.url.startsWith('http')) {
    const url = new URL(tab.url);
    currentUrl.value = { origin: url.origin, pathname: url.pathname, hash: url.hash };
    await loadStore();
  }
});

const loadStore = async () => {
  if (!currentUrl.value) return;
  store.value = await getFormScenarios(currentUrl.value.origin, currentUrl.value.pathname, currentUrl.value.hash);
};

const saveStore = async () => {
  if (!currentUrl.value || !store.value) return;
  await saveFormScenarios(currentUrl.value.origin, currentUrl.value.pathname, currentUrl.value.hash, store.value);
};

const changeScenario = async (id: string) => {
  if (!store.value) return;
  store.value.activeScenarioId = id;
  await saveStore();
};

const addScenario = async () => {
  if (!store.value) return;
  const name = prompt('Nama skenario baru:', `Skenario ${store.value.scenarios.length + 1}`);
  if (!name) return;
  
  const newId = `sc_${Date.now()}`;
  store.value.scenarios.push({ id: newId, name, fields: [] });
  store.value.activeScenarioId = newId;
  await saveStore();
};

const renameScenario = async () => {
  if (!activeScenario.value || !store.value) return;
  const name = prompt('Ubah nama skenario:', activeScenario.value.name);
  if (name && name.trim()) {
    activeScenario.value.name = name.trim();
    await saveStore();
  }
};

const deleteScenario = async () => {
  if (!store.value || store.value.scenarios.length <= 1) {
    alert('Tidak bisa menghapus skenario terakhir.');
    return;
  }
  if (!confirm(`Hapus skenario "${activeScenario.value?.name}"?`)) return;
  
  store.value.scenarios = store.value.scenarios.filter(s => s.id !== store.value!.activeScenarioId);
  store.value.activeScenarioId = store.value.scenarios[0].id;
  await saveStore();
};

const saveForm = async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !currentUrl.value || !activeScenario.value || !store.value) return;

  try {
    const results = await browser.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['/content-scripts/extractForm.js']
    });
    
    const combinedFields: SavedFormField[] = [];
    if (results && Array.isArray(results)) {
      for (const res of results) {
        if (res && Array.isArray(res.result)) {
          combinedFields.push(...res.result);
        }
      }
    }
    
    if (combinedFields.length > 0) {
      activeScenario.value.fields = combinedFields;
      await saveStore();
      
      // Update badge
      browser.action.setBadgeText({ text: '★', tabId: tab.id });
      browser.action.setBadgeBackgroundColor({ color: '#4caf50', tabId: tab.id });
    }
  } catch (error) {
    console.error('Failed to extract form fields', error);
  }
};

const fillSaved = async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || savedFields.value.length === 0) return;

  try {
    await browser.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['/content-scripts/fillSavedForm.js'],
    });
  } catch (error) {
    console.error('Failed to execute fill saved script', error);
  }
};

const removeField = async (index: number) => {
  if (!activeScenario.value) return;
  activeScenario.value.fields.splice(index, 1);
  await saveStore();
  if (activeScenario.value.fields.length === 0) {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) browser.action.setBadgeText({ text: '', tabId: tab.id });
  }
};

const startEdit = (index: number) => {
  editingFieldIndex.value = index;
  editValue.value = savedFields.value[index].value;
};

const saveEdit = async () => {
  if (!activeScenario.value || editingFieldIndex.value === null) return;
  activeScenario.value.fields[editingFieldIndex.value].value = editValue.value;
  await saveStore();
  editingFieldIndex.value = null;
};

const cancelEdit = () => {
  editingFieldIndex.value = null;
};

const clearAll = async () => {
  if (!activeScenario.value) return;
  activeScenario.value.fields = [];
  await saveStore();
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id) browser.action.setBadgeText({ text: '', tabId: tab.id });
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
  } catch (err) {
    alert('Gagal mengekspor data.');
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
        throw new Error('Format JSON tidak valid.');
      }
      if (confirm('⚠️ Peringatan: Proses ini akan menghapus dan menimpa seluruh data skenario Autofill yang ada saat ini dengan data dari file backup.\n\nApakah Anda yakin ingin melanjutkan?')) {
        await chrome.storage.local.clear();
        await chrome.storage.local.set(data);
        alert('Data berhasil di-import! Ekstensi siap digunakan dengan data baru.');
        window.location.reload();
      }
    } catch (err) {
      alert('Gagal membaca atau memproses file JSON. Pastikan file valid.');
    }
  };
  input.click();
};

const toggleDebugMode = async () => {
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
    
    const jsonStr = JSON.stringify(logs, null, 2);
    await navigator.clipboard.writeText(jsonStr);
    
    showCopyToast.value = true;
    setTimeout(() => {
      showCopyToast.value = false;
    }, 3000);
  } catch (err: any) {
    console.error('Failed to copy debug logs', err);
    alert(`Failed to copy logs: ${err.message}`);
  }
};

</script>

<template>
  <div class="autofill-mode">
    <div class="debug-toast" v-if="showCopyToast">Log disalin!</div>
    <div class="section debug-settings">
      <label class="toggle-label">
        <input type="checkbox" v-model="isDebugMode" @change="toggleDebugMode">
        Mode debug
      </label>
      <button class="btn secondary small-btn" v-if="isDebugMode" @click="copyDebugLogs">Salin log debug</button>
    </div>

    <div class="section saved-fill">
      <div v-if="!currentUrl" class="unsupported-state">
        <div class="unsupported-icon">🚫</div>
        <p>Autofill tidak dapat digunakan di halaman ini.</p>
        <p class="text-muted" style="font-size: 0.8rem; margin-top: 0.2rem;">Silakan buka halaman website (http/https) untuk merekam dan mengisi form.</p>
      </div>
      <template v-else>
        <div class="scenario-block" v-if="store && store.scenarios">
          <div class="scenario-header-row">
            <label class="scenario-label">Skenario Aktif</label>
            <span class="pattern-badge" v-if="urlPattern" :title="'Pola pencocokan: ' + urlPattern">
              Pola: {{ urlPattern }}
            </span>
          </div>
          <select 
            :value="store.activeScenarioId" 
            @change="(e) => changeScenario((e.target as HTMLSelectElement).value)"
            class="scenario-select-full"
          >
            <option v-for="scen in store.scenarios" :key="scen.id" :value="scen.id">
              {{ scen.name }}
            </option>
          </select>
          
          <div class="scenario-actions-text">
            <button class="text-btn" @click="addScenario">Buat Baru</button>
            <span class="divider">•</span>
            <button class="text-btn" @click="renameScenario">Ubah Nama</button>
            <span class="divider" v-if="store.scenarios.length > 1">•</span>
            <button class="text-btn text-danger" v-if="store.scenarios.length > 1" @click="deleteScenario">Hapus</button>
          </div>
        </div>

        <div class="primary-actions">
          <button class="btn primary cta-fill" @click="fillSaved" :disabled="savedFields.length === 0">
            Terapkan Autofill
          </button>
          <button class="btn secondary cta-save" @click="saveForm">
            Rekam Field & Value Saat Ini
          </button>
        </div>

        <div class="status-bar">
          <span class="status-text" v-if="savedFields.length > 0">Merekam {{ savedFields.length }} elemen form</span>
          <span class="status-text empty" v-else>Skenario ini belum merekam form apapun.</span>
          
          <button v-if="savedFields.length > 0" class="text-btn text-danger" @click="clearAll">Bersihkan</button>
        </div>

        <div class="fields-list" v-if="savedFields.length > 0">
        <div class="field-item" v-for="(field, idx) in savedFields" :key="idx">
          <div class="field-info">
            <div class="field-name" :title="field.label || field.name || field.id">
              {{ field.label || field.name || field.id || ('Field ' + idx) }}
            </div>
            
            <div class="field-value" v-if="editingFieldIndex !== idx" :title="field.value" @dblclick="startEdit(idx)">
              {{ field.value }}
            </div>
            <div class="field-edit" v-else>
              <input type="text" v-model="editValue" @keyup.enter="saveEdit" @keyup.esc="cancelEdit" autofocus />
              <button class="text-btn" @click="saveEdit">Simpan</button>
              <button class="text-btn" @click="cancelEdit">Batal</button>
            </div>
          </div>
          <div class="field-actions" v-if="editingFieldIndex !== idx">
            <button class="text-btn" @click="startEdit(idx)">Ubah</button>
            <button class="text-btn text-danger" @click="removeField(idx)">Hapus</button>
          </div>
        </div>
        </div>
      </template>
    </div>

    <!-- Manajemen Data Global Section -->
    <div class="global-data-panel">
      <div class="panel-header">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        <span>Manajemen Data Global</span>
      </div>
      <p class="panel-desc">Export atau import seluruh data Autofill Anda (lintas skenario & URL) untuk dipindah ke browser/PC lain.</p>
      <div class="panel-actions">
        <button class="btn outline icon-btn" @click="exportAllData" title="Download backup JSON">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          Export
        </button>
        <button class="btn outline icon-btn" @click="importAllData" title="Upload backup JSON">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          Import
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.autofill-mode {
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.section {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}
h3 {
  margin: 0;
  font-size: 1.1rem;
}
.unsupported-state {
  text-align: center;
  padding: 2rem 1rem;
  background: var(--surface);
  border: 1px dashed var(--border);
  border-radius: 8px;
  color: var(--text);
}
.unsupported-icon {
  font-size: 2rem;
  margin-bottom: 0.5rem;
}

.scenario-block {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.scenario-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}
.pattern-badge {
  font-size: 0.7rem;
  color: var(--primary, #1976d2);
  background: rgba(25, 118, 210, 0.08);
  padding: 0.15rem 0.4rem;
  border-radius: 4px;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: monospace;
}
.scenario-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 0.05em;
}
.scenario-select-full {
  width: 100%;
  padding: 0.6rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
  font-size: 0.95rem;
  font-weight: 500;
  appearance: auto; /* allows native dropdown arrow */
}
.scenario-actions-text {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.2rem;
}
.text-btn {
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-size: 0.8rem;
  font-weight: 500;
  padding: 0;
  cursor: pointer;
  transition: color 0.2s;
}
.text-btn:hover {
  color: var(--text);
  text-decoration: underline;
}
.text-btn.text-danger {
  color: var(--danger);
}
.text-btn.text-danger:hover {
  color: var(--danger);
}
.divider {
  color: var(--border);
  font-size: 0.8rem;
}

.primary-actions {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.cta-fill {
  width: 100%;
  padding: 0.8rem;
  font-size: 1.05rem;
  font-weight: 600;
}
.cta-save {
  width: 100%;
  padding: 0.6rem;
  font-size: 0.9rem;
}

.status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.4rem 0;
  border-bottom: 1px dashed var(--border);
}
.status-text {
  font-size: 0.85rem;
  color: var(--text);
  font-weight: 500;
}
.status-text.empty {
  color: var(--text-muted);
}
.fields-list {
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--surface);
}
.field-item {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem;
  border-bottom: 1px solid var(--border);
  align-items: center;
}
.field-item:last-child {
  border-bottom: none;
}
.field-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
.field-name {
  font-size: 0.8rem;
  font-weight: bold;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.field-value {
  font-size: 0.85rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: text;
}
.field-edit {
  display: flex;
  gap: 0.2rem;
  align-items: center;
}
.field-actions {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.field-edit input {
  flex: 1;
  min-width: 0;
  padding: 0.2rem;
  border: 1px solid var(--accent);
  border-radius: 2px;
  background: var(--bg);
  color: var(--text);
}
.debug-settings {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border);
}
.toggle-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
  cursor: pointer;
}
.small-btn {
  padding: 0.2rem 0.5rem;
  font-size: 0.75rem;
}
.debug-toast {
  position: absolute;
  top: 10px;
  right: 10px;
  background: var(--success);
  color: white;
  padding: 0.3rem 0.6rem;
  border-radius: 4px;
  font-size: 0.8rem;
  animation: fadein 0.3s;
  z-index: 1000;
}
@keyframes fadein {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* Global Data Management Panel */
.global-data-panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-top: 0.5rem;
  box-shadow: 0 2px 4px rgba(0,0,0,0.02);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--text);
}

.panel-header svg {
  width: 1.2rem;
  height: 1.2rem;
  color: var(--accent);
}

.panel-desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.panel-actions {
  display: flex;
  gap: 0.8rem;
  margin-top: 0.5rem;
}

.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  flex: 1;
}

.icon-btn svg {
  width: 1.1rem;
  height: 1.1rem;
}

.btn.outline {
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text);
}

.btn.outline:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: rgba(var(--accent-rgb, 59, 130, 246), 0.05);
}
</style>
