<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { getFormScenarios, saveFormScenarios, normalizeUrlPath, normalizeUrlHash } from '@/utils/savedForm';
import type { SavedFormField, ScenarioStore } from '@/utils/savedForm';
import emptyFormUrl from '@/assets/empty-form.svg';

const currentUrl = ref<{ origin: string; pathname: string; hash: string } | null>(null);
const store = ref<ScenarioStore | null>(null);
const editingFieldIndex = ref<number | null>(null);
const editValue = ref<string>('');
const isRecording = ref<boolean>(false);

const shortcutHint = computed(() => {
  return navigator.platform.toLowerCase().includes('mac') ? 'CMD+SHIFT+F' : 'CTRL+SHIFT+F';
});

const urlPattern = computed(() => {
  if (!currentUrl.value) return '';
  return normalizeUrlPath(currentUrl.value.pathname) + normalizeUrlHash(currentUrl.value.hash);
});

const activeScenario = computed(() => {
  if (!store.value) return null;
  return store.value.scenarios.find(s => s.id === store.value?.activeScenarioId) || store.value.scenarios[0];
});

const savedFields = computed(() => {
  return activeScenario.value ? activeScenario.value.fields : [];
});

onMounted(async () => {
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
  const name = prompt('New scenario name:', `Scenario ${store.value.scenarios.length + 1}`);
  if (!name || !name.trim()) return;

  const newId = `sc_${Date.now()}`;
  store.value.scenarios.push({ id: newId, name: name.trim(), fields: [] });
  store.value.activeScenarioId = newId;
  await saveStore();
};

const renameScenario = async () => {
  if (!activeScenario.value || !store.value) return;
  const name = prompt('Rename scenario:', activeScenario.value.name);
  if (name && name.trim()) {
    activeScenario.value.name = name.trim();
    await saveStore();
  }
};

const deleteScenario = async () => {
  if (!store.value || store.value.scenarios.length <= 1) {
    alert('Cannot delete the last remaining scenario.');
    return;
  }
  if (!confirm(`Delete scenario "${activeScenario.value?.name}"?`)) return;

  store.value.scenarios = store.value.scenarios.filter(s => s.id !== store.value!.activeScenarioId);
  store.value.activeScenarioId = store.value.scenarios[0].id;
  await saveStore();
};

const saveForm = async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !currentUrl.value || !activeScenario.value || !store.value) return;

  isRecording.value = true;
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
      browser.action.setBadgeText({ text: String(combinedFields.length), tabId: tab.id });
      browser.action.setBadgeBackgroundColor({ color: '#0F766E', tabId: tab.id });
    }
  } catch (error) {
    console.error('Failed to extract form fields', error);
  } finally {
    isRecording.value = false;
  }
};

const fillSaved = async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || savedFields.value.length === 0) return;

  try {
    await browser.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['/content-scripts/fillSavedForm.js']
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
</script>

<template>
  <div class="autofill-mode">
    <!-- Unsupported page state -->
    <div v-if="!currentUrl" class="empty-card">
      <img :src="emptyFormUrl" alt="Unsupported page illustration" class="empty-asset" />
      <h2 class="empty-title">Page not supported</h2>
      <p class="empty-desc">
        Open a standard web page (http or https) to record and replay form values.
      </p>
    </div>

    <template v-else>
      <!-- Scenario Selector Card -->
      <section class="card scenario-card" v-if="store && store.scenarios">
        <div class="scenario-header">
          <label class="field-heading" for="scenario-select">Active Scenario</label>
          <span class="url-pattern" v-if="urlPattern" :title="urlPattern">
            {{ urlPattern }}
          </span>
        </div>

        <div class="select-wrap">
          <select
            id="scenario-select"
            :value="store.activeScenarioId"
            @change="(e) => changeScenario((e.target as HTMLSelectElement).value)"
            class="scenario-select"
          >
            <option v-for="scen in store.scenarios" :key="scen.id" :value="scen.id">
              {{ scen.name }}
            </option>
          </select>
          <span class="select-caret" aria-hidden="true">v</span>
        </div>

        <div class="scenario-actions">
          <button type="button" class="inline-action accent" @click="addScenario">New</button>
          <button type="button" class="inline-action" @click="renameScenario">Rename</button>
          <button
            v-if="store.scenarios.length > 1"
            type="button"
            class="inline-action danger"
            @click="deleteScenario"
          >
            Delete
          </button>
        </div>
      </section>

      <!-- Empty state when no fields are recorded in this scenario -->
      <div v-if="savedFields.length === 0" class="empty-card">
        <img :src="emptyFormUrl" alt="Empty form illustration" class="empty-asset" />
        <h2 class="empty-title">No fields recorded yet</h2>
        <p class="empty-desc">
          Fill out the form on this page once, then record it to save as a reusable scenario for this route.
        </p>
        <button
          type="button"
          class="btn primary full-btn"
          :disabled="isRecording"
          @click="saveForm"
        >
          {{ isRecording ? 'Recording...' : 'Record Current Form' }}
        </button>
      </div>

      <!-- Active state when recorded fields exist -->
      <template v-else>
        <div class="primary-actions">
          <button
            type="button"
            class="btn primary cta-fill"
            @click="fillSaved"
          >
            <span>Apply Autofill</span>
            <span class="shortcut-tag">{{ shortcutHint }}</span>
          </button>
          <button
            type="button"
            class="btn secondary cta-record"
            :disabled="isRecording"
            @click="saveForm"
          >
            {{ isRecording ? 'Recording...' : 'Record Current Form' }}
          </button>
        </div>

        <section class="fields-section">
          <div class="list-header">
            <span class="list-count">{{ savedFields.length }} recorded {{ savedFields.length === 1 ? 'field' : 'fields' }}</span>
            <button type="button" class="inline-action danger" @click="clearAll">Clear all</button>
          </div>

          <div class="fields-list">
            <div class="field-row" v-for="(field, idx) in savedFields" :key="idx">
              <div class="field-info">
                <div class="field-name" :title="field.contextLabel || field.label || field.name || field.id">
                  {{ field.contextLabel || field.label || field.name || field.id || ('Field ' + (idx + 1)) }}
                </div>

                <div
                  v-if="editingFieldIndex !== idx"
                  class="field-value"
                  :title="field.value"
                  @dblclick="startEdit(idx)"
                >
                  {{ field.value }}
                </div>
                <div v-else class="field-edit">
                  <input
                    type="text"
                    v-model="editValue"
                    @keyup.enter="saveEdit"
                    @keyup.esc="cancelEdit"
                    autofocus
                  />
                  <button type="button" class="inline-action accent" @click="saveEdit">Save</button>
                  <button type="button" class="inline-action" @click="cancelEdit">Cancel</button>
                </div>
              </div>

              <div class="row-actions" v-if="editingFieldIndex !== idx">
                <button type="button" class="inline-action" @click="startEdit(idx)">Edit</button>
                <button type="button" class="inline-action danger" @click="removeField(idx)">Remove</button>
              </div>
            </div>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.autofill-mode {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 12px;
}

.scenario-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.scenario-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.field-heading {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.url-pattern {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  color: var(--accent);
  background: var(--accent-tint);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.scenario-select {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 8px 28px 8px 10px;
  background: var(--bg);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.scenario-select:hover {
  border-color: var(--accent);
}

.select-caret {
  position: absolute;
  right: 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  pointer-events: none;
}

.scenario-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.inline-action {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.inline-action:hover {
  color: var(--text);
  text-decoration: underline;
}

.inline-action.accent {
  color: var(--accent);
  font-weight: 600;
}

.inline-action.danger {
  color: var(--danger);
}

.primary-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cta-fill {
  width: 100%;
  justify-content: space-between;
  padding: 11px 14px;
  font-size: 13px;
}

.shortcut-tag {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  opacity: 0.9;
}

.cta-record {
  width: 100%;
  padding: 9px 14px;
  font-size: 12px;
}

.fields-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.list-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.list-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
}

.fields-list {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.field-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--border);
}

.field-row:last-child {
  border-bottom: none;
}

.field-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.field-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.field-value {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: text;
}

.field-edit {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.field-edit input {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  border: 1px solid var(--accent);
  border-radius: 4px;
  background: var(--bg);
  color: var(--text);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.empty-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}

.empty-asset {
  width: 156px;
  height: auto;
  display: block;
}

.empty-title {
  margin: 4px 0 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text);
}

.empty-desc {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
  max-width: 280px;
}

.full-btn {
  width: 100%;
  margin-top: 4px;
  padding: 11px 16px;
  font-size: 13px;
}
</style>
