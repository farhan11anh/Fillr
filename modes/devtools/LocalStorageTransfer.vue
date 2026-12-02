<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { getScriptableTabs } from '@/utils/tabHelpers';
import type { TabInfo } from '@/utils/tabHelpers';
import { transferLocalStorage, exportLocalStorage, importLocalStorage } from '@/utils/transferCoordinator';
import type { StepStatus } from '@/utils/transferCoordinator';
import storageBridgeUrl from '@/assets/storage-bridge.svg';

const tabs = ref<TabInfo[]>([]);
const sourceTabId = ref<number | null>(null);
const destTabId = ref<number | null>(null);

const currentStep = ref<number>(0);
const stepStatus = ref<StepStatus>('waiting');
const errorMessage = ref<string>('');
const isTransferring = computed(() => currentStep.value > 0 && stepStatus.value === 'running');

const isSameTab = computed(() => {
  return sourceTabId.value !== null && sourceTabId.value === destTabId.value;
});

const canTransfer = computed(() => {
  return sourceTabId.value !== null && destTabId.value !== null && !isSameTab.value && !isTransferring.value;
});

onMounted(async () => {
  tabs.value = await getScriptableTabs();
  if (tabs.value.length > 0) {
    sourceTabId.value = tabs.value[0].id;
    destTabId.value = tabs.value.length > 1 ? tabs.value[1].id : tabs.value[0].id;
  }
});

const handleTransfer = async () => {
  if (!canTransfer.value) return;

  const sourceTab = tabs.value.find(t => t.id === sourceTabId.value)!;
  const destTab = tabs.value.find(t => t.id === destTabId.value)!;

  currentStep.value = 1;
  stepStatus.value = 'running';
  errorMessage.value = '';

  await transferLocalStorage(sourceTab, destTab, (step, status, message) => {
    currentStep.value = step;
    stepStatus.value = status;
    if (message && status === 'failed') {
      errorMessage.value = message;
    }
  });
};

const handleExport = async () => {
  if (sourceTabId.value === null) return;
  const sourceTab = tabs.value.find(t => t.id === sourceTabId.value)!;
  try {
    const data = await exportLocalStorage(sourceTab);
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `localstorage_${new URL(sourceTab.origin).hostname}_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err: any) {
    alert('Export failed: ' + err.message);
  }
};

const handleImport = () => {
  if (destTabId.value === null) return;
  const destTab = tabs.value.find(t => t.id === destTabId.value)!;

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
        throw new Error('Invalid JSON format');
      }

      if (confirm(`Warning: Local Storage on target tab (${destTab.origin}) will be replaced with this file.\n\nContinue?`)) {
        currentStep.value = 1;
        stepStatus.value = 'running';
        errorMessage.value = '';

        await importLocalStorage(destTab, data, (step, status, message) => {
          currentStep.value = step;
          stepStatus.value = status;
          if (message && status === 'failed') {
            errorMessage.value = message;
          }
        });
      }
    } catch (err: any) {
      alert('Failed to read JSON file: ' + err.message);
    }
  };
  input.click();
};

const getStepClass = (stepNumber: number): 'waiting' | 'running' | 'success' | 'failed' => {
  if (currentStep.value < stepNumber) return 'waiting';
  if (currentStep.value === stepNumber) {
    return stepStatus.value;
  }
  return currentStep.value > stepNumber ? 'success' : 'waiting';
};

const getStepStatusLabel = (stepNumber: number): string => {
  const st = getStepClass(stepNumber);
  if (st === 'success') return 'Done';
  if (st === 'running') return 'Running';
  if (st === 'failed') return 'Failed';
  return 'Queued';
};

const transferSteps = [
  { num: 1, code: '01', label: 'Clear target storage' },
  { num: 2, code: '02', label: 'Reload target tab' },
  { num: 3, code: '03', label: 'Inject Local Storage' },
  { num: 4, code: '04', label: 'Finalize & sync' }
];
</script>

<template>
  <div class="transfer-mode">
    <!-- Custom Vector Asset Banner (No Generic Icons) -->
    <section class="visual-banner">
      <img :src="storageBridgeUrl" alt="Storage transfer between tabs" class="bridge-asset" />
      <p class="banner-copy">
        Copy tokens, session keys, and config across open browser tabs.
      </p>
    </section>

    <!-- Source & Target Selector Card -->
    <section class="control-card">
      <div class="tab-field">
        <div class="field-top">
          <label class="field-label" for="source-tab-select">Source Tab</label>
          <button
            type="button"
            class="inline-action accent"
            :disabled="isTransferring || !sourceTabId"
            @click="handleExport"
          >
            Export JSON
          </button>
        </div>
        <div class="select-wrap">
          <select
            id="source-tab-select"
            v-model="sourceTabId"
            :disabled="isTransferring"
            class="tab-select"
          >
            <option v-for="tab in tabs" :key="tab.id" :value="tab.id">
              {{ tab.title }} ({{ tab.origin }})
            </option>
          </select>
          <span class="select-caret" aria-hidden="true">v</span>
        </div>
      </div>

      <div class="tab-field">
        <div class="field-top">
          <label class="field-label" for="dest-tab-select">Target Tab</label>
          <button
            type="button"
            class="inline-action accent"
            :disabled="isTransferring || !destTabId"
            @click="handleImport"
          >
            Import JSON
          </button>
        </div>
        <div class="select-wrap">
          <select
            id="dest-tab-select"
            v-model="destTabId"
            :disabled="isTransferring"
            class="tab-select"
          >
            <option v-for="tab in tabs" :key="tab.id" :value="tab.id">
              {{ tab.title }} ({{ tab.origin }})
            </option>
          </select>
          <span class="select-caret" aria-hidden="true">v</span>
        </div>
      </div>

      <p v-if="isSameTab" class="validation-note" role="alert">
        Source and target tabs must be different.
      </p>

      <button
        type="button"
        class="btn primary transfer-cta"
        :disabled="!canTransfer"
        @click="handleTransfer"
      >
        {{ isTransferring ? 'Transferring...' : 'Start Transfer' }}
      </button>
    </section>

    <!-- 4-Step Typographic Progress Tracker -->
    <section v-if="currentStep > 0" class="stepper-card">
      <div class="stepper-heading">Transfer Progress</div>
      <div class="steps-list">
        <div
          v-for="step in transferSteps"
          :key="step.num"
          class="step-row"
          :class="getStepClass(step.num)"
        >
          <div class="step-left">
            <span class="step-code">{{ step.code }}</span>
            <span class="step-label">{{ step.label }}</span>
          </div>
          <span class="step-status">{{ getStepStatusLabel(step.num) }}</span>
        </div>
      </div>

      <div v-if="errorMessage" class="error-banner" role="alert">
        {{ errorMessage }}
      </div>
    </section>
  </div>
</template>

<style scoped>
.transfer-mode {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.visual-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.bridge-asset {
  width: 110px;
  height: auto;
  flex-shrink: 0;
  display: block;
}

.banner-copy {
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.45;
}

.control-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.tab-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.field-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.inline-action {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
}

.inline-action:hover:not(:disabled) {
  text-decoration: underline;
}

.inline-action:disabled {
  color: var(--text-muted);
  opacity: 0.55;
  cursor: not-allowed;
}

.select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.tab-select {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 9px 28px 9px 10px;
  background: var(--bg);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
}

.tab-select:hover:not(:disabled) {
  border-color: var(--accent);
}

.tab-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.select-caret {
  position: absolute;
  right: 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  pointer-events: none;
}

.validation-note {
  margin: 0;
  font-size: 11px;
  font-weight: 500;
  color: var(--danger);
}

.transfer-cta {
  width: 100%;
  margin-top: 2px;
  padding: 11px 14px;
  font-size: 13px;
}

.stepper-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.stepper-heading {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.step-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}

.step-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.step-code,
.step-status {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}

.step-label {
  color: var(--text-muted);
}

.step-row.success .step-code,
.step-row.success .step-status {
  color: var(--success);
}

.step-row.success .step-label {
  color: var(--text);
}

.step-row.running .step-code,
.step-row.running .step-status {
  color: var(--accent);
}

.step-row.running .step-label {
  color: var(--text);
  font-weight: 600;
}

.step-row.failed .step-code,
.step-row.failed .step-status,
.step-row.failed .step-label {
  color: var(--danger);
  font-weight: 600;
}

.error-banner {
  margin-top: 4px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--danger-tint);
  border: 1px solid var(--danger);
  color: var(--danger);
  font-size: 11px;
  line-height: 1.4;
}
</style>
