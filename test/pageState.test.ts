import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  isPageLoading,
  waitForPageIdle,
  detectPageInquiryError,
  detectPageModal,
  handlePageModal
} from '../utils/pageState';

describe('pageState inquiry and modal helpers', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('detects active Quasar .q-loading overlay and waits until it disappears', async () => {
    const loader = document.createElement('div');
    loader.className = 'q-loading';
    loader.style.position = 'fixed';
    loader.style.display = 'block';
    document.body.appendChild(loader);

    expect(isPageLoading()).toBe(true);

    setTimeout(() => {
      loader.remove();
    }, 80);

    const res = await waitForPageIdle({
      initialDelayMs: 10,
      pollIntervalMs: 30,
      settleDelayMs: 20,
      maxWaitMs: 2000
    });

    expect(res.waited).toBe(true);
    expect(res.timedOut).toBe(false);
    expect(isPageLoading()).toBe(false);
  });

  it('detects Quasar negative notification inquiry errors', () => {
    const notif = document.createElement('div');
    notif.className = 'q-notification bg-negative';
    notif.style.position = 'fixed';
    notif.textContent = 'Inquiry Rekening gagal: Timeout koneksi ke host ESB';
    document.body.appendChild(notif);

    expect(detectPageInquiryError()).toBe('Inquiry Rekening gagal: Timeout koneksi ke host ESB');
  });

  it('ignores routine required-field validation alerts like "Wajib diisi"', () => {
    const alertEl = document.createElement('div');
    alertEl.setAttribute('role', 'alert');
    alertEl.style.position = 'fixed';
    alertEl.textContent = 'Wajib diisi';
    document.body.appendChild(alertEl);

    expect(detectPageInquiryError()).toBeNull();
  });

  it('does NOT misclassify a Quasar confirmation modal with material icon "error" as an inquiry error', () => {
    const dialog = document.createElement('div');
    dialog.className = 'q-dialog';
    dialog.style.position = 'fixed';
    dialog.innerHTML = `
      <div class="q-card" style="position: fixed;">
        <div class="text-h6"><i class="q-icon material-icons">error</i>Konfirmasi Nomor Telepon Nasabah</div>
        <div>Mohon lakukan konfirmasi terhadap data nasabah dibawah ini.</div>
        <button class="q-btn" style="position: fixed;">Ya, Sudah Benar</button>
      </div>
    `;
    document.body.appendChild(dialog);

    expect(detectPageInquiryError()).toBeNull();

    const modal = detectPageModal();
    expect(modal).not.toBeNull();
    expect(modal?.signature).toBe('Konfirmasi Nomor Telepon Nasabah');
    expect(modal?.buttons[0].text).toBe('Ya, Sudah Benar');
  });

  it('auto-clicks remembered button when modal matches savedActions', async () => {
    const dialog = document.createElement('div');
    dialog.className = 'q-dialog';
    dialog.style.position = 'fixed';
    dialog.innerHTML = `
      <div class="q-card" style="position: fixed;">
        <div class="text-h6">Konfirmasi Nomor Telepon Nasabah</div>
        <button class="q-btn" id="btn-cancel" style="position: fixed;">Batal</button>
        <button class="q-btn" id="btn-ok" style="position: fixed;">Ya, Sudah Benar</button>
      </div>
    `;
    document.body.appendChild(dialog);

    const onOk = vi.fn(() => {
      dialog.remove();
    });
    document.getElementById('btn-ok')!.addEventListener('click', onOk);

    const res = await handlePageModal({
      savedActions: [
        { modalSignature: 'Konfirmasi Nomor Telepon Nasabah', buttonText: 'Ya, Sudah Benar' }
      ]
    });

    expect(onOk).toHaveBeenCalled();
    expect(res.handled).toBe('auto');
    expect(res.buttonText).toBe('Ya, Sudah Benar');
  });
});
