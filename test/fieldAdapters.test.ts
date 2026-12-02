import { describe, it, expect, beforeEach } from 'vitest';
import { UniversalDropdownAdapter, QuasarSelectAdapter, QuasarBtnToggleAdapter, extractLeadingQueryToken, getAdapterForElement } from '../utils/fieldAdapters';
import { deepQuerySelectorAll } from '../utils/fieldUtils';

describe('UniversalDropdownAdapter', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('detects elements with role=combobox or aria-haspopup=listbox', () => {
    const div = document.createElement('div');
    div.setAttribute('role', 'combobox');
    expect(UniversalDropdownAdapter.detect(div)).toBe(true);

    const divPopup = document.createElement('div');
    divPopup.setAttribute('aria-haspopup', 'listbox');
    expect(UniversalDropdownAdapter.detect(divPopup)).toBe(true);

    const regularInput = document.createElement('input');
    regularInput.type = 'text';
    expect(UniversalDropdownAdapter.detect(regularInput)).toBe(false);
  });

  it('detects popular custom dropdown classes like Ant Design and MUI', () => {
    const antSelect = document.createElement('div');
    antSelect.className = 'ant-select ant-select-single';
    expect(UniversalDropdownAdapter.detect(antSelect)).toBe(true);

    const muiSelect = document.createElement('div');
    muiSelect.className = 'MuiSelect-root';
    expect(UniversalDropdownAdapter.detect(muiSelect)).toBe(true);
  });

  it('reads current value from Ant Design and MUI selectors', () => {
    const antSelect = document.createElement('div');
    antSelect.className = 'ant-select';
    antSelect.innerHTML = '<span class="ant-select-selection-item">Indonesia</span>';
    expect(UniversalDropdownAdapter.read(antSelect)).toBe('Indonesia');

    const muiSelect = document.createElement('div');
    muiSelect.className = 'MuiSelect-root';
    muiSelect.innerHTML = '<div class="MuiSelect-select">Bank BRI</div>';
    expect(UniversalDropdownAdapter.read(muiSelect)).toBe('Bank BRI');
  });

  it('opens popover and selects target option during write', async () => {
    const trigger = document.createElement('div');
    trigger.className = 'ant-select';
    trigger.setAttribute('role', 'combobox');
    document.body.appendChild(trigger);

    // Mock popover creation upon click
    trigger.addEventListener('click', () => {
      const popover = document.createElement('div');
      popover.className = 'ant-select-dropdown';
      popover.innerHTML = `
        <div class="ant-select-item-option" data-value="usd">USD - US Dollar</div>
        <div class="ant-select-item-option" data-value="idr">IDR - Indonesian Rupiah</div>
      `;
      document.body.appendChild(popover);
    });

    let selectedValue = '';
    document.body.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest('.ant-select-item-option');
      if (target) {
        selectedValue = target.getAttribute('data-value') || '';
      }
    });

    await UniversalDropdownAdapter.write(trigger, { value: 'IDR' });
    expect(selectedValue).toBe('idr');
  });
});

describe('deepQuerySelectorAll with Shadow DOM', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('finds elements inside open shadow root', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const shadowInput = document.createElement('input');
    shadowInput.type = 'text';
    shadowInput.className = 'shadow-input-field';
    shadow.appendChild(shadowInput);

    const lightInput = document.createElement('input');
    lightInput.className = 'light-input-field';
    document.body.appendChild(lightInput);

    const allInputs = deepQuerySelectorAll('input');
    expect(allInputs.length).toBe(2);
    expect(allInputs).toContain(shadowInput);
    expect(allInputs).toContain(lightInput);
  });
});

describe('QuasarSelectAdapter enhancements', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('reads searchable input value from q-select with use-input', () => {
    const qSelect = document.createElement('div');
    qSelect.className = 'q-field q-select';
    qSelect.innerHTML = `
      <div class="q-field__inner">
        <div class="q-field__control">
          <div class="q-field__native row items-center">
            <input class="q-field__input q-placeholder col" value="002 - BANK BRI">
          </div>
        </div>
      </div>
    `;
    expect(QuasarSelectAdapter.read(qSelect)).toBe('002 - BANK BRI');
  });

  it('reads chips from multiple q-select', () => {
    const qSelect = document.createElement('div');
    qSelect.className = 'q-field q-select';
    qSelect.innerHTML = `
      <div class="q-field__control">
        <div class="q-field__native">
          <div class="q-chip"><div class="q-chip__content">USD</div></div>
          <div class="q-chip"><div class="q-chip__content">IDR</div></div>
        </div>
      </div>
    `;
    expect(QuasarSelectAdapter.read(qSelect)).toEqual(['USD', 'IDR']);
  });

  it('reads span value from non-searchable q-select with empty focus-target input (e.g. Biaya)', () => {
    const qSelect = document.createElement('div');
    qSelect.className = 'q-field q-select';
    qSelect.innerHTML = `
      <div class="q-field__control">
        <div class="q-field__native row items-center">
          <span>30,000.00</span>
          <input class="q-select__focus-target" readonly value="">
        </div>
      </div>
    `;
    expect(QuasarSelectAdapter.read(qSelect)).toBe('30,000.00');
  });

  it('reads active button from q-btn-toggle with green/positive class (e.g. Mode Transaksi)', () => {
    const btnToggle = document.createElement('div');
    btnToggle.className = 'q-btn-toggle';
    btnToggle.innerHTML = `
      <button class="q-btn">Tunai</button>
      <button class="q-btn bg-positive text-white">Rekening</button>
      <button class="q-btn">Kartu</button>
    `;
    expect(QuasarBtnToggleAdapter.read(btnToggle)).toBe('Rekening');
  });

  it('extracts leading query token for composite frontend dropdown values (e.g. Kode Pos Tujuan)', () => {
    expect(extractLeadingQueryToken('10210 - BENDUNGAN HILIR - JAKARTA PUSAT')).toBe('10210');
    expect(extractLeadingQueryToken('10210 BENDUNGAN HILIR')).toBe('10210');
    expect(extractLeadingQueryToken('10210, TANAH ABANG')).toBe('10210');
    expect(extractLeadingQueryToken('ABALIDBS - PT. BANK PEMBANGUNAN DAERAH BALI')).toBe('ABALIDBS');
    expect(extractLeadingQueryToken('10210 (BENDUNGAN HILIR)')).toBe('10210');
    expect(extractLeadingQueryToken('10210 - BENDUNGAN HILIR', '10210')).toBe('10210');
  });
});
