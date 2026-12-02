<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { getScriptableTabs } from '@/utils/tabHelpers';
import type { TabInfo } from '@/utils/tabHelpers';
import { transferLocalStorage } from '@/utils/transferCoordinator';
import type { StepStatus } from '@/utils/transferCoordinator';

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
    if (tabs.value.length > 1) {
      destTabId.value = tabs.value[1].id;
    } else {
      destTabId.value = tabs.value[0].id; // Let it be same for now, but disable button
    }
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
    const data = await import('@/utils/transferCoordinator').then(m => m.exportLocalStorage(sourceTab));
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `localstorage_${new URL(sourceTab.origin).hostname}_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err: any) {
    alert('Gagal mengekspor: ' + err.message);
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
        throw new Error('Format tidak valid');
      }
      
      if (confirm(`Peringatan: Local Storage di tab tujuan (${destTab.origin}) akan DITIMPA dengan data dari file ini.\n\nLanjutkan?`)) {
        currentStep.value = 1;
        stepStatus.value = 'running';
        errorMessage.value = '';
        
        await import('@/utils/transferCoordinator').then(m => m.importLocalStorage(destTab, data, (step, status, message) => {
          currentStep.value = step;
          stepStatus.value = status;
          if (message && status === 'failed') {
            errorMessage.value = message;
          }
        }));
      }
    } catch (err: any) {
      alert('Gagal membaca file JSON: ' + err.message);
    }
  };
  input.click();
};

const getStepClass = (stepNumber: number) => {
  if (currentStep.value < stepNumber) return 'waiting';
  if (currentStep.value === stepNumber) {
    return stepStatus.value;
  }
  return currentStep.value > stepNumber ? 'success' : 'waiting';
};
</script>

<template>
  <div class="transfer-mode">
    <div class="info-banner">
      <svg class="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
      <div class="info-text">
        <p>Salin seluruh data kredensial, token, dan konfigurasi Local Storage antar tab.</p>
      </div>
    </div>

    <div class="card-panel">
      <div class="form-group">
        <label>Tab Sumber (Copy dari)</label>
        <div class="select-wrapper">
          <select v-model="sourceTabId" :disabled="isTransferring" class="modern-select">
            <option v-for="tab in tabs" :key="tab.id" :value="tab.id">
              {{ tab.title }} ({{ tab.origin }})
            </option>
          </select>
          <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </div>
        <button class="btn text-btn btn-sm mt-1 align-self-start" style="padding-left: 0; display: inline-flex; align-items: center; gap: 4px;" @click="handleExport" :disabled="isTransferring || !sourceTabId">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          Export localStorage ke File JSON
        </button>
      </div>

      <div class="transfer-divider">
        <div class="line"></div>
        <div class="icon-circle">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>
        </div>
        <div class="line"></div>
      </div>

      <div class="form-group">
        <label>Tab Tujuan (Paste ke)</label>
        <div class="select-wrapper">
          <select v-model="destTabId" :disabled="isTransferring" class="modern-select dest">
            <option v-for="tab in tabs" :key="tab.id" :value="tab.id">
              {{ tab.title }} ({{ tab.origin }})
            </option>
          </select>
          <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </div>
        <button class="btn text-btn btn-sm mt-1 align-self-start" style="padding-left: 0; display: inline-flex; align-items: center; gap: 4px;" @click="handleImport" :disabled="isTransferring || !destTabId">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 14px; height: 14px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          Import JSON ke tab tujuan ini
        </button>
      </div>
      
      <p class="error-text" v-if="isSameTab">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
        Tab sumber dan tujuan tidak boleh sama.
      </p>

      <button 
        class="btn primary transfer-btn" 
        :class="{ loading: isTransferring }"
        :disabled="!canTransfer" 
        @click="handleTransfer"
      >
        <svg v-if="!isTransferring" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>
        <svg v-else class="spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-dashoffset="32"></circle></svg>
        <span>{{ isTransferring ? 'Memproses Transfer...' : 'Mulai Transfer' }}</span>
      </button>
    </div>

    <div class="stepper-box" v-if="currentStep > 0">
      <h4 class="stepper-title">Status Proses</h4>
      <div class="steps-list">
        <div class="step-item" :class="getStepClass(1)">
          <div class="step-indicator"></div>
          <span class="step-label">Clear data tujuan</span>
        </div>
        <div class="step-item" :class="getStepClass(2)">
          <div class="step-indicator"></div>
          <span class="step-label">Reload tab tujuan</span>
        </div>
        <div class="step-item" :class="getStepClass(3)">
          <div class="step-indicator"></div>
          <span class="step-label">Injeksi data Local Storage</span>
        </div>
        <div class="step-item" :class="getStepClass(4)">
          <div class="step-indicator"></div>
          <span class="step-label">Finalisasi & Sinkronisasi</span>
        </div>
      </div>
      
      <div class="alert-box error" v-if="errorMessage">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
        <span>{{ errorMessage }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.transfer-mode {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.info-banner {
  display: flex;
  gap: 0.75rem;
  padding: 0.8rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-muted);
  align-items: flex-start;
}

.info-icon {
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
  margin-top: 0.1rem;
  color: var(--accent);
}

.info-text p {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.4;
}

.card-panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  box-shadow: 0 2px 8px rgba(0,0,0,0.02);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.form-group label {
  font-weight: 500;
  font-size: 0.85rem;
  color: var(--text);
}

.select-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.modern-select {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  padding: 0.7rem 2.5rem 0.7rem 0.8rem;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text);
  font-size: 0.9rem;
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
}

.modern-select:hover:not(:disabled) {
  border-color: var(--accent);
}

.modern-select:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb, 59, 130, 246), 0.15);
}

.modern-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  background: var(--surface);
}

.select-wrapper .chevron {
  position: absolute;
  right: 0.8rem;
  width: 1.2rem;
  height: 1.2rem;
  color: var(--text-muted);
  pointer-events: none;
}

.transfer-divider {
  display: flex;
  align-items: center;
  margin: 0.5rem 0;
  gap: 1rem;
}

.transfer-divider .line {
  flex: 1;
  height: 1px;
  background: var(--border);
}

.transfer-divider .icon-circle {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  background: var(--bg);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.transfer-divider .icon-circle svg {
  width: 1rem;
  height: 1rem;
}

.modern-select.dest {
  border-color: rgba(var(--accent-rgb, 59, 130, 246), 0.3);
}

.error-text {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--danger);
  font-size: 0.85rem;
  margin: 0.5rem 0 0 0;
}

.error-text svg {
  width: 1rem;
  height: 1rem;
}

.transfer-btn {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.8rem;
  font-size: 0.95rem;
}

.transfer-btn svg {
  width: 1.1rem;
  height: 1.1rem;
}

.spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Stepper */
.stepper-box {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem 1.25rem;
}

.stepper-title {
  margin: 0 0 1rem 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text);
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.step-item {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  position: relative;
  padding-bottom: 1.2rem;
}

.step-item:last-child {
  padding-bottom: 0;
}

/* Line connecting steps */
.step-item:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 18px;
  bottom: 0;
  width: 2px;
  background: var(--border);
}

.step-indicator {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--bg);
  border: 2px solid var(--border);
  z-index: 1;
}

.step-label {
  font-size: 0.85rem;
  color: var(--text-muted);
}

/* Step Status Modifiers */
.step-item.success .step-indicator {
  background: var(--success);
  border-color: var(--success);
}
.step-item.success .step-label {
  color: var(--text);
}
.step-item.success:not(:last-child)::after {
  background: var(--success);
}

.step-item.running .step-indicator {
  background: var(--surface);
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb, 59, 130, 246), 0.2);
}
.step-item.running .step-label {
  color: var(--accent);
  font-weight: 600;
}

.step-item.failed .step-indicator {
  background: var(--danger);
  border-color: var(--danger);
}
.step-item.failed .step-label {
  color: var(--danger);
  font-weight: 600;
}

.alert-box {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin-top: 1.2rem;
  padding: 0.75rem;
  border-radius: 6px;
  font-size: 0.85rem;
  line-height: 1.4;
}

.alert-box.error {
  background: rgba(var(--danger-rgb, 239, 68, 68), 0.1);
  color: var(--danger);
  border: 1px solid rgba(var(--danger-rgb, 239, 68, 68), 0.2);
}

.alert-box svg {
  width: 1.1rem;
  height: 1.1rem;
  flex-shrink: 0;
  margin-top: 0.1rem;
}

.text-btn {
  background: transparent;
  border: none;
  color: var(--accent);
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 500;
  padding: 0.2rem 0.4rem;
  transition: color 0.2s;
}

.text-btn:hover:not(:disabled) {
  color: var(--accent-hover);
  text-decoration: underline;
}

.text-btn:disabled {
  color: var(--text-muted);
  cursor: not-allowed;
  opacity: 0.6;
}

.mt-1 {
  margin-top: 0.5rem;
}
</style>
