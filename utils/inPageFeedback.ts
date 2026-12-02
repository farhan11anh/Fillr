import brandMarkSvg from '@/assets/brand-mark.svg?raw';
import inquiryErrorSvg from '@/assets/inquiry-error.svg?raw';

export interface ProgressToastState {
  title: string;
  subtitle: string;
  badge: string;
  percent: number;
  variant: 'accent' | 'success';
}

export interface FailedFieldItem {
  name: string;
  reason: string;
}

export interface ErrorPopupOptions {
  failedFields: FailedFieldItem[];
  pageAlert?: string | null;
  onRetryFailed?: () => void;
}

export interface ModalToastOptions {
  mode: 'paused' | 'auto';
  modalTitle: string;
  buttonText?: string;
  onSkip?: () => void;
  onUndo?: () => void;
}

const HOST_ID = 'fillrkit-inpage-feedback-host';

const resolveTheme = async (): Promise<'light' | 'dark'> => {
  try {
    const data = await chrome.storage.local.get(['fillkit_theme']);
    if (data?.fillkit_theme === 'dark') return 'dark';
    if (data?.fillkit_theme === 'light') return 'light';
  } catch {
    // Fallback to media query
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const escapeHtml = (str: string): string => {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

const getBaseStyles = (theme: 'light' | 'dark'): string => {
  const isDark = theme === 'dark';
  const c = isDark
    ? {
        canvas: '#111214',
        surface: '#191B1F',
        recessed: '#0C0D0F',
        dangerTint: '#2B1416',
        border: '#2A2D34',
        borderStrong: '#3F444F',
        text: '#F3F2EE',
        textMuted: '#9B9991',
        textOnAccent: '#071F1D',
        accent: '#2DD4BF',
        accentHover: '#14B8A6',
        accentTint: '#112E2B',
        warning: '#FBBF24',
        warningTint: '#2C220D',
        danger: '#F87171',
        success: '#4ADE80',
        shadow: '0 14px 36px -6px rgba(0, 0, 0, 0.48)'
      }
    : {
        canvas: '#F7F6F2',
        surface: '#FFFFFF',
        recessed: '#EFEDE6',
        dangerTint: '#FEF2F2',
        border: '#E4E1D8',
        borderStrong: '#C9C5B8',
        text: '#141413',
        textMuted: '#5C5A54',
        textOnAccent: '#FFFFFF',
        accent: '#0F766E',
        accentHover: '#115E59',
        accentTint: '#E6F4F1',
        warning: '#B45309',
        warningTint: '#FEF3C7',
        danger: '#B91C1C',
        success: '#15803D',
        shadow: '0 14px 36px -6px rgba(0, 0, 0, 0.14)'
      };

  return `
    :host {
      all: initial;
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: 'Instrument Sans', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
    }
    *, *::before, *::after { box-sizing: border-box; }
    .card {
      background: ${c.surface};
      color: ${c.text};
      border: 1px solid ${c.borderStrong};
      border-radius: 12px;
      box-shadow: ${c.shadow};
      font-family: 'Instrument Sans', system-ui, -apple-system, sans-serif;
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .toast-card {
      width: 340px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .top-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .mini-brand {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      display: flex;
    }
    .mini-brand svg { width: 18px; height: 18px; border-radius: 4px; }
    .toast-title {
      font-size: 12px;
      font-weight: 600;
      color: ${c.text};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .badge-mono {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      font-weight: 500;
      color: ${c.accent};
      flex-shrink: 0;
    }
    .badge-mono.success { color: ${c.success}; }
    .toast-sub {
      font-size: 11px;
      color: ${c.textMuted};
      line-height: 1.4;
      margin: 0;
    }
    .progress-track {
      width: 100%;
      height: 4px;
      border-radius: 2px;
      background: ${c.recessed};
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      border-radius: 2px;
      background: ${c.accent};
      transition: width 0.25s ease;
    }
    .progress-fill.success { background: ${c.success}; }

    /* Persistent Actionable Error Popup */
    .popup-card {
      width: 380px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 13px;
    }
    .brand-title {
      font-size: 13px;
      font-weight: 700;
      color: ${c.text};
    }
    .error-tag {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      font-weight: 500;
      color: ${c.danger};
      background: ${c.dangerTint};
      padding: 2px 7px;
      border-radius: 4px;
    }
    .hero-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .error-asset {
      width: 96px;
      flex-shrink: 0;
      display: flex;
    }
    .error-asset svg { width: 96px; height: auto; display: block; }
    .hero-text {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .hero-title {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      color: ${c.text};
      line-height: 1.3;
    }
    .hero-desc {
      margin: 0;
      font-size: 11px;
      color: ${c.textMuted};
      line-height: 1.45;
    }
    .page-alert-box {
      padding: 8px 10px;
      border-radius: 6px;
      background: ${c.dangerTint};
      border: 1px solid ${c.danger};
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .page-alert-label {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      font-weight: 600;
      color: ${c.danger};
    }
    .page-alert-msg {
      font-size: 11px;
      font-weight: 500;
      color: ${c.text};
      line-height: 1.4;
      word-break: break-word;
    }
    .failed-list {
      background: ${c.canvas};
      border: 1px solid ${c.border};
      border-radius: 8px;
      max-height: 150px;
      overflow-y: auto;
    }
    .failed-item {
      padding: 8px 10px;
      border-bottom: 1px solid ${c.border};
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .failed-item:last-child { border-bottom: none; }
    .failed-name {
      font-size: 11px;
      font-weight: 600;
      color: ${c.text};
    }
    .failed-reason {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      color: ${c.danger};
      word-break: break-word;
    }
    .actions-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .actions-row.single {
      grid-template-columns: 1fr;
    }
    .btn {
      padding: 9px 14px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      border: 1px solid transparent;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .btn:focus-visible {
      outline: 2px solid ${c.accent};
      outline-offset: 2px;
    }
    .btn-dismiss {
      background: ${c.surface};
      color: ${c.text};
      border-color: ${c.borderStrong};
    }
    .btn-dismiss:hover {
      border-color: ${c.accent};
    }
    .btn-retry {
      background: ${c.accent};
      color: ${c.textOnAccent};
    }
    .btn-retry:hover {
      background: ${c.accentHover};
    }

    /* Page Modal Warning & Auto-Click Toast */
    .modal-toast {
      width: 364px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .modal-toast.paused {
      border-color: ${c.warning};
    }
    .modal-badge {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .modal-badge.paused {
      color: ${c.warning};
      background: ${c.warningTint};
    }
    .modal-badge.auto {
      color: ${c.accent};
      background: ${c.accentTint};
    }
    .modal-ref-box {
      padding: 7px 10px;
      border-radius: 6px;
      background: ${c.canvas};
      border: 1px solid ${c.border};
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .modal-ref-title {
      font-size: 11px;
      font-weight: 600;
      color: ${c.text};
      word-break: break-word;
    }
    .modal-ref-desc {
      font-size: 11px;
      color: ${c.textMuted};
      line-height: 1.4;
      margin: 0;
    }
    .modal-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .modal-status-text {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;
      font-size: 10px;
      font-weight: 500;
      color: ${c.textMuted};
    }
    .modal-status-text.paused {
      color: ${c.warning};
    }
    .modal-inline-btn {
      background: transparent;
      border: none;
      padding: 0;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      color: ${c.textMuted};
      cursor: pointer;
    }
    .modal-inline-btn:hover {
      color: ${c.text};
      text-decoration: underline;
    }
  `;
};

export class InPageFeedbackController {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private theme: 'light' | 'dark' = 'light';
  private dismissTimer: ReturnType<typeof setTimeout> | null = null;

  async init() {
    this.theme = await resolveTheme();
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();

    this.host = document.createElement('div');
    this.host.id = HOST_ID;
    this.shadow = this.host.attachShadow({ mode: 'closed' });
    document.body.appendChild(this.host);
  }

  private clearTimer() {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
  }

  showProgressToast(state: ProgressToastState, autoDismissMs?: number) {
    if (!this.shadow) return;
    this.clearTimer();

    const pct = Math.max(5, Math.min(100, Math.round(state.percent)));
    const isSuccess = state.variant === 'success';

    this.shadow.innerHTML = `
      <style>${getBaseStyles(this.theme)}</style>
      <div class="card toast-card" role="status" aria-live="polite">
        <div class="top-row">
          <div class="brand-left">
            <span class="mini-brand">${brandMarkSvg}</span>
            <span class="toast-title">${escapeHtml(state.title)}</span>
          </div>
          <span class="badge-mono ${isSuccess ? 'success' : ''}">${escapeHtml(state.badge)}</span>
        </div>
        <p class="toast-sub">${escapeHtml(state.subtitle)}</p>
        <div class="progress-track">
          <div class="progress-fill ${isSuccess ? 'success' : ''}" style="width: ${pct}%"></div>
        </div>
      </div>
    `;

    if (autoDismissMs && autoDismissMs > 0) {
      this.dismissTimer = setTimeout(() => {
        this.destroy();
      }, autoDismissMs);
    }
  }

  showErrorPopup(options: ErrorPopupOptions) {
    if (!this.shadow) return;
    this.clearTimer();

    const count = options.failedFields.length;
    const headline =
      count > 0
        ? `${count} ${count === 1 ? 'field' : 'fields'} failed after 3 retries`
        : 'Page inquiry error detected';

    const pageAlertHtml = options.pageAlert
      ? `
        <div class="page-alert-box">
          <span class="page-alert-label">Detected page alert</span>
          <span class="page-alert-msg">${escapeHtml(options.pageAlert)}</span>
        </div>
      `
      : '';

    const failedListHtml =
      count > 0
        ? `
        <div class="failed-list">
          ${options.failedFields
            .map(
              (f) => `
            <div class="failed-item">
              <span class="failed-name">${escapeHtml(f.name)}</span>
              <span class="failed-reason">${escapeHtml(f.reason)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : '';

    const hasRetry = Boolean(options.onRetryFailed && count > 0);

    this.shadow.innerHTML = `
      <style>${getBaseStyles(this.theme)}</style>
      <div class="card popup-card" role="alertdialog" aria-label="FillrKit autofill error">
        <div class="top-row">
          <div class="brand-left">
            <span class="mini-brand">${brandMarkSvg}</span>
            <span class="brand-title">FillrKit</span>
          </div>
          <span class="error-tag">INQUIRY ERROR</span>
        </div>

        <div class="hero-row">
          <span class="error-asset">${inquiryErrorSvg}</span>
          <div class="hero-text">
            <h3 class="hero-title">${escapeHtml(headline)}</h3>
            <p class="hero-desc">Page inquiry returned an error or kept dependent fields locked. Review the source field or retry failed items.</p>
          </div>
        </div>

        ${pageAlertHtml}
        ${failedListHtml}

        <div class="actions-row ${hasRetry ? '' : 'single'}">
          <button type="button" class="btn btn-dismiss" id="fillr-dismiss-btn">Dismiss</button>
          ${hasRetry ? `<button type="button" class="btn btn-retry" id="fillr-retry-btn">Retry Failed (${count})</button>` : ''}
        </div>
      </div>
    `;

    const dismissBtn = this.shadow.getElementById('fillr-dismiss-btn');
    dismissBtn?.addEventListener('click', () => this.destroy());

    if (hasRetry && options.onRetryFailed) {
      const retryBtn = this.shadow.getElementById('fillr-retry-btn');
      retryBtn?.addEventListener('click', () => {
        options.onRetryFailed?.();
      });
    }
  }

  showModalToast(options: ModalToastOptions, autoDismissMs?: number) {
    if (!this.shadow) return;
    this.clearTimer();

    const isPaused = options.mode === 'paused';
    const title = isPaused ? 'Waiting for modal action' : 'Auto-clicked modal action';
    const badge = isPaused ? 'PAUSED' : 'AUTO';
    const desc = isPaused
      ? 'Click an action button on the modal to continue. Your choice will be remembered.'
      : `Clicked "${options.buttonText || 'action'}" automatically and resumed autofill.`;
    const footerStatus = isPaused ? 'Listening for click on modal...' : 'Saved in active scenario';
    const actionLabel = isPaused ? 'Skip wait' : (options.onUndo ? 'Undo' : '');

    this.shadow.innerHTML = `
      <style>${getBaseStyles(this.theme)}</style>
      <div class="card modal-toast ${isPaused ? 'paused' : 'auto'}" role="status" aria-live="polite">
        <div class="top-row">
          <div class="brand-left">
            <span class="mini-brand">${brandMarkSvg}</span>
            <span class="toast-title">${escapeHtml(title)}</span>
          </div>
          <span class="modal-badge ${isPaused ? 'paused' : 'auto'}">${badge}</span>
        </div>
        <div class="modal-ref-box">
          <span class="modal-ref-title">${escapeHtml(options.modalTitle)}</span>
          <p class="modal-ref-desc">${escapeHtml(desc)}</p>
        </div>
        <div class="modal-footer">
          <span class="modal-status-text ${isPaused ? 'paused' : ''}">${escapeHtml(footerStatus)}</span>
          ${actionLabel ? `<button type="button" class="modal-inline-btn" id="fillr-modal-action-btn">${escapeHtml(actionLabel)}</button>` : ''}
        </div>
      </div>
    `;

    const actionBtn = this.shadow.getElementById('fillr-modal-action-btn');
    if (actionBtn) {
      actionBtn.addEventListener('click', () => {
        if (isPaused) {
          options.onSkip?.();
        } else {
          options.onUndo?.();
          this.destroy();
        }
      });
    }

    if (autoDismissMs && autoDismissMs > 0) {
      this.dismissTimer = setTimeout(() => {
        this.destroy();
      }, autoDismissMs);
    }
  }

  destroy() {
    this.clearTimer();
    if (this.host && this.host.parentNode) {
      this.host.parentNode.removeChild(this.host);
    }
    this.host = null;
    this.shadow = null;
  }
}
