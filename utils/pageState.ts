import type { SavedModalAction } from './savedForm';

const LOADING_SELECTORS = [
  '.q-loading',
  '.q-inner-loading',
  '.q-spinner',
  '.q-loading-bar',
  '[aria-busy="true"]',
  '.ant-spin-spinning',
  '.MuiCircularProgress-root',
  '.loading-overlay'
].join(', ');

const MODAL_SELECTORS = [
  '.q-dialog .q-card',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '.ant-modal-content',
  '.MuiDialog-paper'
].join(', ');

const isVisibleElement = (el: Element): boolean => {
  const htmlEl = el as HTMLElement;
  const style = window.getComputedStyle(htmlEl);
  if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
    return false;
  }
  if (typeof htmlEl.getBoundingClientRect === 'function') {
    const rect = htmlEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0 && htmlEl.offsetParent === null && style.position !== 'fixed') {
      return false;
    }
  }
  return true;
};

/**
 * Extracts clean text from a DOM node after stripping Material/Quasar icon ligatures
 * (e.g. <i class="material-icons">error</i> -> removed so it doesn't pollute text as "errorKonfirmasi...").
 */
export const extractCleanDomText = (el: Element): string => {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.q-icon, .material-icons, .material-icons-outlined, .material-symbols-outlined, svg, [aria-hidden="true"]').forEach((n) => n.remove());
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
};

export const isPageLoading = (root: Document | Element = document): boolean => {
  const candidates = Array.from(root.querySelectorAll(LOADING_SELECTORS));
  return candidates.some((el) => {
    if (el.classList.contains('q-loading-bar') && el.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    return isVisibleElement(el);
  });
};

export interface WaitIdleOptions {
  initialDelayMs?: number;
  maxWaitMs?: number;
  pollIntervalMs?: number;
  settleDelayMs?: number;
  onWaiting?: () => void;
}

export const waitForPageIdle = async (options: WaitIdleOptions = {}): Promise<{ waited: boolean; timedOut: boolean }> => {
  const {
    initialDelayMs = 150,
    maxWaitMs = 15000,
    pollIntervalMs = 200,
    settleDelayMs = 250,
    onWaiting
  } = options;

  if (initialDelayMs > 0) {
    await new Promise((r) => setTimeout(r, initialDelayMs));
  }

  if (!isPageLoading()) {
    return { waited: false, timedOut: false };
  }

  if (onWaiting) onWaiting();

  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    if (!isPageLoading()) {
      if (settleDelayMs > 0) {
        await new Promise((r) => setTimeout(r, settleDelayMs));
      }
      if (!isPageLoading()) {
        return { waited: true, timedOut: false };
      }
    }
  }

  return { waited: true, timedOut: true };
};

export interface DetectedPageModal {
  element: HTMLElement;
  signature: string;
  buttons: Array<{ el: HTMLElement; text: string }>;
}

const normalizeText = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Detects an active interactive modal/dialog on the page (e.g. Quasar .q-dialog confirmation modal)
 * while ignoring FillrKit's own shadow host.
 */
export const detectPageModal = (root: Document | Element = document): DetectedPageModal | null => {
  const candidates = Array.from(root.querySelectorAll(MODAL_SELECTORS));
  for (const cand of candidates) {
    const htmlEl = cand as HTMLElement;
    if (htmlEl.id === 'fillrkit-inpage-feedback-host' || htmlEl.closest('#fillrkit-inpage-feedback-host')) {
      continue;
    }
    if (!isVisibleElement(htmlEl)) continue;

    // Collect clickable action buttons inside the modal
    const rawBtns = Array.from(htmlEl.querySelectorAll('button, .q-btn, [role="button"]')) as HTMLElement[];
    const buttons: Array<{ el: HTMLElement; text: string }> = [];
    const seenEls = new Set<HTMLElement>();
    for (const btn of rawBtns) {
      if (seenEls.has(btn) || !isVisibleElement(btn)) continue;
      if ((btn as HTMLButtonElement).disabled || btn.getAttribute('aria-disabled') === 'true') continue;
      const text = extractCleanDomText(btn);
      if (text) {
        seenEls.add(btn);
        buttons.push({ el: btn, text });
      }
    }

    if (buttons.length === 0) continue;

    // Determine a clean, stable modal signature (prefer heading/title)
    const titleEl = htmlEl.querySelector('.q-dialog__title, .text-h6, .text-subtitle1, h1, h2, h3, h4, .ant-modal-title, .MuiDialogTitle-root');
    let signature = titleEl ? extractCleanDomText(titleEl) : '';
    if (!signature) {
      const fullClean = extractCleanDomText(htmlEl);
      signature = fullClean.slice(0, 72);
    }
    if (!signature) signature = 'Page Confirmation Modal';

    return {
      element: htmlEl,
      signature,
      buttons
    };
  }
  return null;
};

export interface ModalActionResult {
  handled: 'none' | 'auto' | 'learned' | 'closed' | 'skipped';
  signature?: string;
  buttonText?: string;
}

export interface HandleModalOptions {
  savedActions?: SavedModalAction[];
  maxWaitMs?: number;
  onWaitingUser?: (signature: string, skipWait: () => void) => void;
  onAutoClicked?: (signature: string, buttonText: string) => void;
}

/**
 * Handles an active page modal:
 * - If an action was previously remembered for this modal signature, auto-clicks it and waits for modal close.
 * - Otherwise pauses autofill, notifies the user via warning toast, listens for which button the user clicks,
 *   and returns the learned { signature, buttonText } so it can be remembered for next time.
 */
export const handlePageModal = async (options: HandleModalOptions = {}): Promise<ModalActionResult> => {
  const modal = detectPageModal();
  if (!modal) return { handled: 'none' };

  const { savedActions = [], maxWaitMs = 60000, onWaitingUser, onAutoClicked } = options;
  const normSig = normalizeText(modal.signature);

  // 1. Check if we already remember what action the user clicks on this modal
  const remembered = savedActions.find((a) => {
    const savedSig = normalizeText(a.modalSignature);
    return savedSig === normSig || normSig.includes(savedSig) || savedSig.includes(normSig);
  });

  if (remembered) {
    const normBtn = normalizeText(remembered.buttonText);
    const matchBtn = modal.buttons.find((b) => {
      const bt = normalizeText(b.text);
      return bt === normBtn || bt.includes(normBtn) || normBtn.includes(bt);
    });

    if (matchBtn) {
      matchBtn.el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      matchBtn.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      matchBtn.el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      matchBtn.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      try { matchBtn.el.click(); } catch {}

      if (onAutoClicked) onAutoClicked(modal.signature, matchBtn.text);

      // Wait briefly for modal to close
      const closeStart = Date.now();
      while (Date.now() - closeStart < 4000) {
        await new Promise((r) => setTimeout(r, 150));
        if (!document.body.contains(modal.element) || !isVisibleElement(modal.element)) {
          break;
        }
      }

      return { handled: 'auto', signature: modal.signature, buttonText: matchBtn.text };
    }
  }

  // 2. First time seeing this modal: pause and wait for user to click an action button (and learn it!)
  return new Promise<ModalActionResult>((resolve) => {
    let finished = false;
    let clickedButtonText: string | undefined;

    const cleanup = () => {
      modal.element.removeEventListener('click', onModalClick, true);
      observer.disconnect();
      clearTimeout(timer);
    };

    const finish = (result: ModalActionResult) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(result);
    };

    const onModalClick = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button, .q-btn, [role="button"]') as HTMLElement | null;
      if (btn && modal.element.contains(btn)) {
        const text = extractCleanDomText(btn);
        if (text) {
          clickedButtonText = text;
        }
        // Wait briefly for modal to close, then resolve with learned action
        setTimeout(() => {
          finish({
            handled: clickedButtonText ? 'learned' : 'closed',
            signature: modal.signature,
            buttonText: clickedButtonText
          });
        }, 350);
      }
    };

    modal.element.addEventListener('click', onModalClick, true);

    const observer = new MutationObserver(() => {
      if (!document.body.contains(modal.element) || !isVisibleElement(modal.element)) {
        finish({
          handled: clickedButtonText ? 'learned' : 'closed',
          signature: modal.signature,
          buttonText: clickedButtonText
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    const timer = setTimeout(() => {
      finish({ handled: 'skipped', signature: modal.signature });
    }, maxWaitMs);

    if (onWaitingUser) {
      onWaitingUser(modal.signature, () => {
        finish({ handled: 'skipped', signature: modal.signature });
      });
    }
  });
};

const INQUIRY_ERROR_KEYWORDS = [
  'gagal',
  'timeout',
  'time out',
  'tidak ditemukan',
  'not found',
  'failed',
  'invalid',
  'ditolak',
  'koneksi',
  'network error',
  'esb',
  'internal server error'
];

const IGNORED_MESSAGES = [
  'wajib diisi',
  'field is required',
  'required',
  'harus diisi',
  'minimum 3 characters',
  'tekan tombol refresh',
  'konfirmasi'
];

const looksLikeInquiryError = (rawText: string): boolean => {
  const text = normalizeText(rawText);
  if (!text || text.length < 4 || text.length > 300) return false;
  if (IGNORED_MESSAGES.some((ign) => text === ign || text.includes(ign))) return false;
  return INQUIRY_ERROR_KEYWORDS.some((kw) => text.includes(kw));
};

/**
 * Scans the page for actual inquiry error notifications (e.g. Quasar negative notifications).
 * Confirmation modals (such as "Konfirmasi Nomor Telepon Nasabah") are handled separately
 * by detectPageModal() / handlePageModal() and never falsely reported as inquiry errors.
 */
export const detectPageInquiryError = (root: Document | Element = document): string | null => {
  const notifSelectors = [
    '.q-notification.bg-negative',
    '.q-notification--negative',
    '.q-notification .q-notification__message',
    '.ant-message-error',
    '.MuiAlert-standardError',
    '.MuiAlert-filledError'
  ];

  for (const sel of notifSelectors) {
    const nodes = Array.from(root.querySelectorAll(sel));
    for (const n of nodes) {
      if (!isVisibleElement(n)) continue;
      const text = extractCleanDomText(n);
      if (text && (sel.includes('negative') || sel.includes('Error') || looksLikeInquiryError(text))) {
        return text.slice(0, 180);
      }
    }
  }

  // Only treat [role="alert"] outside modal confirmation dialogs as inquiry error
  const alerts = Array.from(root.querySelectorAll('[role="alert"]'));
  for (const alertEl of alerts) {
    if (!isVisibleElement(alertEl)) continue;
    if (alertEl.closest('.q-dialog, [role="dialog"], [role="alertdialog"]')) continue;
    const text = extractCleanDomText(alertEl);
    if (looksLikeInquiryError(text)) {
      return text.slice(0, 180);
    }
  }

  return null;
};
