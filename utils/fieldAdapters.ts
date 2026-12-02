

export interface ReadResult {
  value: string | string[];
  optionValue?: string | string[];
  optionLabel?: string | string[];
}

export interface FieldAdapter {
  name: string;
  detect: (element: Element) => boolean;
  read: (element: Element) => string | string[] | ReadResult;
  write: (element: Element, value: any) => Promise<void>;
}

import { callVueRpc } from './vueRpc';
import { dlog } from './debug';

/**
 * Extracts the leading code/token from a composite frontend display string
 * so backend autocomplete/inquiry endpoints receive the raw query key
 * (e.g. "10210 - BENDUNGAN HILIR, JAKARTA" -> "10210", "ABALIDBS - PT. BPD BALI" -> "ABALIDBS").
 */
export const extractLeadingQueryToken = (fullValue: string, optionValue?: string): string => {
  const cleanFull = (fullValue || '').trim();
  const cleanOpt = (optionValue || '').trim();

  if (cleanOpt && cleanOpt.length >= 3 && cleanOpt !== cleanFull && cleanFull.toLowerCase().startsWith(cleanOpt.toLowerCase())) {
    return cleanOpt;
  }

  if (!cleanFull) return cleanOpt;

  // 1. Standard composite separators used by frontend formatters (" - ", " | ", " / ", ": ", " (")
  const sepMatch = cleanFull.match(/^([^\s\-|/(:]+(?:\s+[^\s\-|/(:]+)?)\s*(?:[-–|/:]|[(])/);
  if (sepMatch && sepMatch[1]) {
    const token = sepMatch[1].trim();
    if (token.length >= 3 && token.length < cleanFull.length) {
      return token;
    }
  }

  // 2. Leading postal/numeric/alphanumeric code followed by space or comma (e.g. "10210 BENDUNGAN HILIR" or "10210, TANAH ABANG")
  const firstTokenMatch = cleanFull.match(/^([A-Za-z0-9._-]{3,})[\s,]+.+$/);
  if (firstTokenMatch && firstTokenMatch[1]) {
    return firstTokenMatch[1].trim();
  }

  return cleanFull;
};

export const NativeSelectAdapter: FieldAdapter = {
  name: 'NativeSelect',
  detect: (element: Element) => element.tagName.toLowerCase() === 'select',
  read: (element: Element) => {
    const select = element as HTMLSelectElement;
    if (select.multiple) {
      const opts = Array.from(select.selectedOptions);
      return {
        value: opts.map(opt => opt.text.trim()),
        optionValue: opts.map(opt => opt.value),
        optionLabel: opts.map(opt => opt.text.trim())
      };
    }
    const opt = select.options[select.selectedIndex];
    return {
      value: opt?.text?.trim() || '',
      optionValue: opt?.value || '',
      optionLabel: opt?.text?.trim() || ''
    };
  },
  write: async (element: Element, data: any) => {
    const select = element as HTMLSelectElement;
    
    // Support passing either a string value, an array, or a SavedFormField object
    let valStr: string[] = [];
    let optionValues: string[] = [];
    let optionLabels: string[] = [];
    
    const isMultiple = element.hasAttribute('multiple') || element.classList.contains('q-select--multiple') || Boolean(element.querySelector('.q-field__native[multiple]')) || Array.isArray(data?.modelValue);

    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      if (isMultiple) {
        valStr = data.value ? String(data.value).split(',') : [];
        optionValues = data.optionValue ? String(data.optionValue).split(',') : [];
        optionLabels = data.optionLabel ? String(data.optionLabel).split(',') : [];
      } else {
        valStr = data.value ? [String(data.value)] : [];
        optionValues = data.optionValue ? [String(data.optionValue)] : [];
        optionLabels = data.optionLabel ? [String(data.optionLabel)] : [];
      }
    } else {
      const v = Array.isArray(data) ? data : [data];
      valStr = v.filter(Boolean).map(String);
    }
    
    let changed = false;

    for (let i = 0; i < select.options.length; i++) {
      const option = select.options[i];
      if (!option) continue;
      const optVal = option.value;
      const optText = option.text.trim();
      
      let shouldSelect = false;
      if (optionValues.length > 0 && optionValues.includes(optVal)) {
        shouldSelect = true;
      } else if (optionLabels.length > 0 && optionLabels.includes(optText)) {
        shouldSelect = true;
      } else if (valStr.includes(optText) || valStr.includes(optVal)) {
        shouldSelect = true;
      }
      
      if (option.selected !== shouldSelect) {
        option.selected = shouldSelect;
        changed = true;
      }
    }

    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      select.dispatchEvent(new Event('blur', { bubbles: true }));
    }
  }
};

export const QuasarSelectAdapter: FieldAdapter = {
  name: 'QuasarSelect',
  detect: (element: Element) => element.classList.contains('q-select'),
  read: (element: Element) => {
    // 1. Multiple select chips
    const chips = element.querySelectorAll('.q-chip__content');
    if (chips.length > 0) {
      const chipTexts = Array.from(chips).map(chip => chip.textContent?.trim() || '').filter(Boolean);
      if (chipTexts.length > 0) return chipTexts;
    }

    // 2. Searchable input inside q-select (use-input), excluding non-searchable focus target
    const innerInput = element.querySelector<HTMLInputElement>('input.q-field__input:not(.q-select__focus-target), input.q-field__native:not(.q-select__focus-target)');
    if (innerInput && !innerInput.readOnly && innerInput.value && innerInput.value !== 'add') {
      return innerInput.value.trim();
    }

    // 3. Rendered text/span inside .q-field__native
    const nativeContainer = element.querySelector('.q-field__native');
    if (nativeContainer) {
      const span = nativeContainer.querySelector('span:not(.q-placeholder)');
      if (span && span.textContent && span.textContent.trim()) {
        return span.textContent.trim();
      }
      const clone = nativeContainer.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('input, .q-icon, [aria-hidden="true"]').forEach(el => el.remove());
      const txt = clone.textContent?.trim() || '';
      if (txt && txt !== 'add') return txt;
    }

    // 4. Direct textContent fallback
    const directText = element.querySelector('.q-field__native')?.textContent?.trim() || '';
    if (directText && directText !== 'add') return directText;

    return '';
  },
  write: async (element: Element, data: any) => {
    let valStr: string[] = [];
    let optionValues: string[] = [];
    let optionLabels: string[] = [];
    
    const isMultiple = element.hasAttribute('multiple') || element.classList.contains('q-select--multiple') || Boolean(element.querySelector('.q-field__native[multiple]')) || Array.isArray(data?.modelValue);

    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      if (isMultiple) {
        valStr = data.value ? String(data.value).split(',') : [];
        optionValues = data.optionValue ? String(data.optionValue).split(',') : [];
        optionLabels = data.optionLabel ? String(data.optionLabel).split(',') : [];
      } else {
        valStr = data.value ? [String(data.value)] : [];
        optionValues = data.optionValue ? [String(data.optionValue)] : [];
        optionLabels = data.optionLabel ? [String(data.optionLabel)] : [];
      }
    } else {
      const v = Array.isArray(data) ? data : [data];
      valStr = v.filter(Boolean).map(String);
    }
    
    const count = Math.max(valStr.length, optionLabels.length, optionValues.length);
    if (count === 0) return;
    
    // 1. Try Vue instance setter first if modelValue is present
    let modelValue = data?.modelValue;
    const debugMode = data?.__debugMode;
    
    if (modelValue !== undefined && modelValue !== null) {
      if (debugMode) dlog('QuasarSelectAdapter', 'info', 'Attempting vue-instance write', { candidates: valStr });
      try {
        const originalId = element.id;
        const tempId = `fillr_temp_${Math.random().toString(36).substr(2, 9)}`;
        element.id = tempId;
        await callVueRpc('SET_MODEL', tempId, modelValue);
        if (originalId) {
          element.id = originalId;
        } else {
          element.removeAttribute('id');
        }
        if (debugMode) dlog('QuasarSelectAdapter', 'info', `vue-instance write success`);
        console.log(`[Fillr] Fill success via vue-instance for Quasar select`);
        
        // Wait a bit for rendering
        await new Promise(r => setTimeout(r, 150));
        
        // Verify
        const currentRead = QuasarSelectAdapter.read(element);
        const normalize = (t: string | undefined) => (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
        const normCandidates = [optionLabels[0], optionValues[0], valStr[0]].filter(Boolean).map(c => normalize(c as string));
        
        let verifySuccess = false;
        if (Array.isArray(currentRead)) {
           verifySuccess = currentRead.some(r => normCandidates.some(c => normalize(r) === c || normalize(r).includes(c)));
        } else {
           verifySuccess = normCandidates.some(c => normalize(currentRead as string) === c || normalize(currentRead as string).includes(c));
        }
        
        if (verifySuccess) {
          return;
        } else {
          if (debugMode) dlog('QuasarSelectAdapter', 'warn', `vue-instance verification failed. Fallback to click-label`, { currentRead, normCandidates });
          console.warn(`[Fillr] vue-instance fill verification failed. Fallback to click-label.`);
        }
      } catch (err: any) {
        if (debugMode) dlog('QuasarSelectAdapter', 'warn', `vue-instance fill failed: ${err.message}. Fallback to click-label`);
        console.warn(`[Fillr] vue-instance fill failed: ${err.message}. Fallback to click-label`);
      }
    }

    if (debugMode) dlog('QuasarSelectAdapter', 'info', 'Attempting native/click write', { candidates: valStr });

    // Click and focus control container and dropdown arrow to trigger click-to-open.
    // IMPORTANT: Do NOT click .q-field__append broadly because it may contain a Refresh <button> (e.g. Jenis Transaksi / Kode Bank).
    const control = (element.querySelector('.q-field__control-container') || element.querySelector('.q-field__native') || element.querySelector('.q-field__control') || element) as HTMLElement;
    const dropdownIcon = element.querySelector('.q-select__dropdown-icon') as HTMLElement | null;
    const focusEl = element.querySelector('input, .q-field__native') as HTMLElement | null;
    // Only treat as searchable input if it's NOT the non-searchable q-select__focus-target and NOT readOnly
    const rawSearchInput = element.querySelector('input.q-field__input:not(.q-select__focus-target)') as HTMLInputElement | null;
    const inputEl = rawSearchInput && !rawSearchInput.readOnly ? rawSearchInput : null;
    
    if (focusEl) {
      focusEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      focusEl.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
      try { focusEl.focus(); } catch (e) {}
    }

    const clickTargets = [dropdownIcon, control].filter(Boolean) as HTMLElement[];
    for (const target of clickTargets) {
      // Never click inside a button (e.g. refresh/clear button)
      if (target.closest('button')) continue;
      target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      try { target.click(); } catch (e) {}
    }

    // Also trigger via Vue RPC if available
    try {
      const originalId = element.id;
      const tempId = `fillr_temp_${Math.random().toString(36).substr(2, 9)}`;
      element.id = tempId;
      await callVueRpc('SHOW_POPUP', tempId);
      if (originalId) element.id = originalId;
      else element.removeAttribute('id');
    } catch (e) {}

    for (let i = 0; i < count; i++) {
      const candidates = [optionLabels[i], optionValues[i], valStr[i]].filter(Boolean);
      if (candidates.length === 0) continue;
      
      const primaryVal = candidates[0]; // use for input typing
      const normalize = (t: string | undefined) => (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const normCandidates = candidates.map(c => normalize(c as string));
      
      let menu: Element | null = null;
      const ariaControlsId = inputEl?.getAttribute('aria-controls') || element.getAttribute('aria-owns');
      
      const findMenu = () => {
        let m: Element | null = null;
        if (ariaControlsId) {
          m = document.getElementById(ariaControlsId);
          if (m) {
            const qMenu = m.closest('.q-menu') || m.querySelector('.q-menu');
            if (qMenu) m = qMenu;
          }
        }
        if (!m) {
          const menus = Array.from(document.querySelectorAll('.q-menu'));
          m = menus.find(menu => {
            const style = window.getComputedStyle(menu);
            return style.display !== 'none' && style.visibility !== 'hidden' && menu.getClientRects().length > 0;
          }) || null;
        }
        if (m) {
          const style = window.getComputedStyle(m);
          if (style.display !== 'none' && style.visibility !== 'hidden' && m.getClientRects().length > 0) {
            return m;
          }
        }
        return null;
      };

      const waitForMenuAndOptions = async (timeout: number, targetCandidates: string[] = []): Promise<{ menu: Element, options: Element[] }> => {
        return new Promise((resolve, reject) => {
          const startTime = Date.now();
          
          const check = () => {
            if (Date.now() - startTime > timeout) {
              reject(new Error(`Timeout waiting for dropdown menu for Quasar select`));
              return;
            }
            
            const m = findMenu();
            if (m) {
              // check if it's loading
              const isSearching = m.querySelector('.q-spinner') !== null || element.querySelector('.q-spinner') !== null;
              if (isSearching) {
                setTimeout(check, 250);
                return;
              }
              
              const opts = Array.from(m.querySelectorAll('.q-item'));
              const noDataText = m.textContent?.toLowerCase().trim() || '';
              const isNoData = opts.length === 0 || (opts.length === 1 && (noDataText.includes('tidak ada data') || noDataText.includes('no data')));
              
              if (isNoData) {
                // Not found yet. Maybe still async resolving? Or truly not found.
                setTimeout(check, 250);
                return;
              }
              
              if (opts.length > 0) {
                // If we have specific targets to wait for, check if any option matches
                if (targetCandidates.length > 0) {
                  const foundTarget = opts.some(opt => {
                    const text = normalize(opt.querySelector('.q-item__label')?.textContent || opt.textContent || '');
                    return targetCandidates.some(c => text === c || text.includes(c) || c.includes(text));
                  });
                  
                  if (!foundTarget && Date.now() - startTime < timeout - 1000) {
                    // Option not found yet, maybe still fetching/rendering. Keep waiting.
                    setTimeout(check, 250);
                    return;
                  }
                }
                
                resolve({ menu: m, options: opts });
                return;
              }
            }
            
            setTimeout(check, 250);
          };
          check();
        });
      };

      // 1. First, check if menu is already open with options from clicking the box!
      try {
        if (debugMode) dlog('QuasarSelectAdapter', 'info', `Checking if menu opened directly from click...`);
        const { menu: foundMenu } = await waitForMenuAndOptions(800, normCandidates);
        menu = foundMenu;
        if (debugMode) dlog('QuasarSelectAdapter', 'info', `Menu found directly from click!`);
      } catch (e) {
        // Menu not yet opened or options not yet populated; proceed to typing / input interaction
      }

      // 2. If menu not opened or matching options not visible yet, type into input
      if (!menu && inputEl) {
        const typeIntoSearchInput = (textToType: string) => {
          inputEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
          inputEl.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
          try { inputEl.focus(); } catch (e) {}

          const proto = Object.getPrototypeOf(inputEl);
          const desc = Object.getOwnPropertyDescriptor(proto, 'value');
          if (desc && desc.set) {
            desc.set.call(inputEl, textToType);
          } else {
            inputEl.value = textToType;
          }

          inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: textToType }));
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
          const lastChar = String(textToType).slice(-1) || 'Backspace';
          inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: lastChar, bubbles: true }));
          inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: lastChar, bubbles: true }));
        };

        // Build ordered search queries:
        // 1) Leading token (e.g. "10210" from "10210 - BENDUNGAN HILIR") first so backend inquiry returns results
        // 2) Full value (e.g. "10210 - BENDUNGAN HILIR") as fallback
        // 3) 3-char prefix (e.g. "102") if leading token > 3 chars
        // 4) Empty string "" (clear filter) as last resort
        const leadingToken = extractLeadingQueryToken(String(primaryVal), optionValues[i]);
        const shortPrefix = leadingToken.length > 3 ? leadingToken.slice(0, 3) : '';
        const querySequence: Array<{ q: string; timeout: number; label: string }> = [];
        const seenQueries = new Set<string>();

        const pushQuery = (q: string, timeout: number, label: string) => {
          if (seenQueries.has(q)) return;
          seenQueries.add(q);
          querySequence.push({ q, timeout, label });
        };

        if (leadingToken && leadingToken.length >= 3 && leadingToken !== primaryVal) {
          pushQuery(leadingToken, 5000, 'leading-token');
        }
        pushQuery(String(primaryVal), 5000, 'full-value');
        if (shortPrefix && shortPrefix.length >= 3) {
          pushQuery(shortPrefix, 5000, 'short-prefix');
        }
        pushQuery('', 3000, 'clear-filter');

        for (const step of querySequence) {
          if (debugMode) dlog('QuasarSelectAdapter', 'info', `Typing [${step.label}] into searchable select: "${step.q}"`);
          typeIntoSearchInput(step.q);
          try {
            const { menu: foundMenu } = await waitForMenuAndOptions(step.timeout, normCandidates);
            menu = foundMenu;
            break;
          } catch (stepErr: any) {
            if (debugMode) dlog('QuasarSelectAdapter', 'warn', `Query [${step.label}] ("${step.q}") did not yield matching option: ${stepErr.message}`);
          }
        }

        if (!menu) {
          if (debugMode) dlog('QuasarSelectAdapter', 'error', `All query fallbacks failed for "${primaryVal}"`);
          throw new Error(`Timeout waiting for dropdown menu options after fallback`);
        }
      } else if (!menu) {
        // Dropdown without input: try wait menu once more with longer timeout
        try {
          const { menu: foundMenu } = await waitForMenuAndOptions(3000, normCandidates);
          menu = foundMenu;
        } catch (e) {
          throw new Error('Timeout waiting for dropdown menu to appear');
        }
      }

      if (!menu) continue;
      await new Promise(r => setTimeout(r, 100)); // slight delay for render stability

      // Re-query options as they might have changed after fallback
      const finalOptions = Array.from(menu.querySelectorAll('.q-item'));
      
      // 1. Exact match
      let targetOption = finalOptions.find(opt => {
        const text = normalize(opt.querySelector('.q-item__label')?.textContent || opt.textContent || '');
        return normCandidates.includes(text);
      });
      
      // 2. Partial match
      if (!targetOption) {
        targetOption = finalOptions.find(opt => {
          const text = normalize(opt.querySelector('.q-item__label')?.textContent || opt.textContent || '');
          return normCandidates.some(c => text.includes(c) || c.includes(text));
        });
      }
      if (targetOption) {
        targetOption.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
        targetOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        targetOption.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        targetOption.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        try { (targetOption as HTMLElement).click(); } catch(e) {}
        if (debugMode) dlog('QuasarSelectAdapter', 'info', `Option clicked successfully`);
      } else {
        if (debugMode) dlog('QuasarSelectAdapter', 'error', `Option "${primaryVal}" not found in Quasar select`);
        throw new Error(`Option "${primaryVal}" not found in Quasar select`);
      }
      // Wait for rendering the new value
      await new Promise(r => setTimeout(r, 150));
      
      // Verify
      const currentRead = QuasarSelectAdapter.read(element);
      let verifySuccess = false;
      if (Array.isArray(currentRead)) {
         verifySuccess = currentRead.some(r => candidates.some(c => normalize(r) === normalize(c as string) || normalize(r).includes(normalize(c as string))));
      } else {
         verifySuccess = candidates.some(c => normalize(currentRead as string) === normalize(c as string) || normalize(currentRead as string).includes(normalize(c as string)));
      }
      
      if (!verifySuccess) {
         throw new Error(`Failed to verify filled value for Quasar select. Expected one of: ${candidates.join(', ')}. Got: ${currentRead}`);
      }
    }
    
    // Close menu and trigger blurs
    if (element.hasAttribute('multiple') || element.querySelector('.q-field__native')?.hasAttribute('multiple')) {
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
    
    // Simulate blur for inquiry triggers and notify reactive listeners
    const blurTargetInput = element.querySelector('input') || element.querySelector('.q-field__control') || element;
    blurTargetInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    blurTargetInput.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    try { (blurTargetInput as HTMLElement).blur(); } catch(e) {}

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    const parentField = element.closest('.q-field');
    if (parentField && parentField !== element) {
      parentField.dispatchEvent(new Event('input', { bubbles: true }));
      parentField.dispatchEvent(new Event('change', { bubbles: true }));
    }
    
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
};

export const QuasarRadioAdapter: FieldAdapter = {
  name: 'QuasarRadio',
  detect: (element: Element) => element.classList.contains('q-radio'),
  read: (element: Element) => {
    if (!element.classList.contains('q-radio--checked') && element.getAttribute('aria-checked') !== 'true') return '';
    const input = element.querySelector('input[type="radio"]') as HTMLInputElement;
    if (input && input.value && input.value !== 'on') return input.value;
    const label = element.querySelector('.q-radio__label');
    return label?.textContent?.trim() || element.textContent?.trim() || '';
  },
  write: async (element: Element, data: any) => {
    const input = element.querySelector('input[type="radio"]') as HTMLInputElement | null;
    
    element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    element.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    try { (element as HTMLElement).focus(); } catch (e) {}

    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    try { (element as HTMLElement).click(); } catch (e) {}

    if (input) {
      if (!input.checked) input.checked = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      try { input.click(); } catch (e) {}
    }

    let modelValue = data?.modelValue !== undefined ? data.modelValue : (data?.value || input?.value);
    if (modelValue !== undefined) {
      try {
        const originalId = element.id;
        const tempId = `fillr_temp_${Math.random().toString(36).substr(2, 9)}`;
        element.id = tempId;
        await callVueRpc('SET_MODEL', tempId, modelValue);
        if (originalId) element.id = originalId;
        else element.removeAttribute('id');
      } catch (e) {}
    }
  }
};

export const QuasarCheckboxAdapter: FieldAdapter = {
  name: 'QuasarCheckbox',
  detect: (element: Element) => element.classList.contains('q-checkbox'),
  read: (element: Element) => {
    if (!element.classList.contains('q-checkbox--truthy') && element.getAttribute('aria-checked') !== 'true') return '';
    const input = element.querySelector('input[type="checkbox"]') as HTMLInputElement;
    if (input && input.value && input.value !== 'on') return input.value;
    const label = element.querySelector('.q-checkbox__label');
    return label?.textContent?.trim() || element.textContent?.trim() || 'true';
  },
  write: async (element: Element, data: any) => {
    // Determine if it should be checked based on saved value
    let valStr = '';
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      valStr = data.value || '';
    } else {
      const v = Array.isArray(data) ? data[0] : data;
      valStr = String(v || '');
    }
    
    const isChecked = element.classList.contains('q-checkbox--truthy') || element.getAttribute('aria-checked') === 'true';
    if ((valStr && !isChecked) || (!valStr && isChecked)) {
      element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      try { (element as HTMLElement).click(); } catch (e) {}
    }
  }
};

export const QuasarBtnToggleAdapter: FieldAdapter = {
  name: 'QuasarBtnToggle',
  detect: (element: Element) => element.classList.contains('q-btn-toggle'),
  read: (element: Element) => {
    const activeBtn =
      element.querySelector('button[aria-pressed="true"]') ||
      element.querySelector('button.q-btn--active') ||
      element.querySelector('button.bg-primary, button.bg-positive, button.bg-green, button.bg-secondary, button.text-white') ||
      element.querySelector('button.text-primary, button.text-positive, button.text-green') ||
      Array.from(element.querySelectorAll('button')).find(btn => {
        const bg = window.getComputedStyle(btn).backgroundColor;
        return bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== 'rgb(255, 255, 255)';
      });
    return activeBtn?.textContent?.trim() || '';
  },
  write: async (element: Element, data: any) => {
    let valStr = '';
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      valStr = data.value || '';
    } else {
      const v = Array.isArray(data) ? data[0] : data;
      valStr = String(v || '');
    }
    if (!valStr) return;
    const btns = Array.from(element.querySelectorAll('button'));
    const normalize = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
    const targetVal = normalize(valStr);
    const targetBtn = btns.find(btn => normalize(btn.textContent || '') === targetVal || normalize(btn.textContent || '').includes(targetVal));
    if (targetBtn) {
      targetBtn.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      targetBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      targetBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      targetBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      try { targetBtn.click(); } catch (e) {}
    }
  }
};

export const QuasarTabAdapter: FieldAdapter = {
  name: 'QuasarTab',
  detect: (element: Element) => element.classList.contains('q-tab'),
  read: (element: Element) => {
    if (element.classList.contains('q-tab--active') || element.getAttribute('aria-selected') === 'true') {
      const label = element.querySelector('.q-tab__label') || element;
      return label.textContent?.trim() || '';
    }
    return '';
  },
  write: async (element: Element, data: any) => {
    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    try { (element as HTMLElement).click(); } catch (e) {}
  }
};

export const QuasarInputAdapter: FieldAdapter = {
  name: 'QuasarInput',
  detect: (element: Element) => {
    if (element.classList.contains('q-select')) return false;
    return (element.classList.contains('q-field') || element.classList.contains('q-input')) && Boolean(element.querySelector('input, textarea'));
  },
  read: (element: Element) => {
    const inputEl = element.querySelector<HTMLInputElement | HTMLTextAreaElement>('input.q-field__native, input.q-field__input, input, textarea');
    return inputEl ? (inputEl.value || '') : '';
  },
  write: async (element: Element, data: any) => {
    const inputEl = element.querySelector<HTMLInputElement | HTMLTextAreaElement>('input.q-field__native, input.q-field__input, input, textarea');
    if (!inputEl) return;

    let valStr = '';
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      valStr = data.value || '';
    } else {
      const v = Array.isArray(data) ? data[0] : data;
      valStr = String(v || '');
    }

    // 1. Try Vue instance setter first for accurate Quasar reactive model & mask synchronization!
    let modelValue = data?.modelValue !== undefined ? data.modelValue : valStr;
    try {
      const originalId = element.id;
      const tempId = `fillr_temp_${Math.random().toString(36).substr(2, 9)}`;
      element.id = tempId;
      await callVueRpc('SET_MODEL', tempId, modelValue);
      if (originalId) element.id = originalId;
      else element.removeAttribute('id');
    } catch (e) {}

    // 2. DOM interaction & native input simulation
    inputEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    try { inputEl.focus(); } catch (e) {}

    const prototype = Object.getPrototypeOf(inputEl);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(inputEl, valStr);
    } else {
      inputEl.value = valStr;
    }

    inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: valStr }));
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: String(valStr).slice(-1), bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: String(valStr).slice(-1), bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    try { inputEl.blur(); } catch (e) {}

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));

    // Check for inquiry / lookup action button in append slot
    const appendBtn = element.querySelector('.q-field__append button, .q-field__append .q-icon[role="button"]') as HTMLElement | null;
    if (appendBtn && !appendBtn.hasAttribute('disabled')) {
      const btnText = (appendBtn.getAttribute('aria-label') || appendBtn.textContent || '').toLowerCase();
      if (btnText.includes('cari') || btnText.includes('search') || btnText.includes('inquiry') || btnText.includes('cek')) {
        appendBtn.click();
      }
    }

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
};

export const GenericAriaComboboxAdapter: FieldAdapter = {
  name: 'GenericAriaCombobox',
  detect: (element: Element) => element.getAttribute('role') === 'combobox',
  read: (element: Element) => {
    const input = element.tagName === 'INPUT' ? element as HTMLInputElement : element.querySelector('input');
    if (input && input.value) return input.value;
    return element.textContent?.trim() || '';
  },
  write: async (element: Element, data: any) => {
    let valStr: string[] = [];
    let optionValues: string[] = [];
    let optionLabels: string[] = [];
    
    const isMultiple = element.hasAttribute('multiple') || element.classList.contains('q-select--multiple') || Boolean(element.querySelector('.q-field__native[multiple]')) || Array.isArray(data?.modelValue);

    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      if (isMultiple) {
        valStr = data.value ? String(data.value).split(',') : [];
        optionValues = data.optionValue ? String(data.optionValue).split(',') : [];
        optionLabels = data.optionLabel ? String(data.optionLabel).split(',') : [];
      } else {
        valStr = data.value ? [String(data.value)] : [];
        optionValues = data.optionValue ? [String(data.optionValue)] : [];
        optionLabels = data.optionLabel ? [String(data.optionLabel)] : [];
      }
    } else {
      const v = Array.isArray(data) ? data : [data];
      valStr = v.filter(Boolean).map(String);
    }
    
    const count = Math.max(valStr.length, optionLabels.length, optionValues.length);
    if (count === 0) return;
    
    const candidates = [optionLabels[0], optionValues[0], valStr[0]].filter(Boolean);
    if (candidates.length === 0) return;
    const primaryVal = candidates[0];

    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    const listboxId = element.getAttribute('aria-controls') || element.getAttribute('aria-owns');
    let listbox: Element | null = null;
    
    await new Promise<void>((resolve, reject) => {
      const checkListbox = () => {
        if (listboxId) listbox = document.getElementById(listboxId);
        if (!listbox) listbox = document.querySelector('[role="listbox"]');
        if (listbox) {
          const style = window.getComputedStyle(listbox);
          if (style.display !== 'none' && style.visibility !== 'hidden' && listbox.getClientRects().length > 0) {
            resolve();
            return true;
          }
        }
        return false;
      };

      if (checkListbox()) return;

      const observer = new MutationObserver(() => {
        if (checkListbox()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });

      setTimeout(() => {
        observer.disconnect();
        reject(new Error(`Timeout waiting for listbox for combobox`));
      }, 5000);
    });

    if (!listbox) return;
    await new Promise(r => setTimeout(r, 100));

    const options = Array.from((listbox as Element).querySelectorAll('[role="option"]')) as Element[];
    const targetOption = options.find(opt => {
      const text = opt.textContent?.trim() || '';
      return candidates.some(c => text === c || text.includes(c as string));
    });

    if (targetOption) {
      targetOption.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    } else {
      throw new Error(`Option "${primaryVal}" not found in combobox`);
    }
  }
};

export const UniversalDropdownAdapter: FieldAdapter = {
  name: 'UniversalDropdown',
  detect: (element: Element) => {
    if (element.classList.contains('q-select')) return false;
    if (element.tagName.toLowerCase() === 'select') return false;

    if (element.getAttribute('role') === 'combobox') return true;
    if (element.getAttribute('aria-haspopup') === 'listbox' || element.getAttribute('aria-haspopup') === 'menu') return true;
    
    const classList = element.className && typeof element.className === 'string' ? element.className : '';
    if (/ant-select|MuiSelect|select__control|custom-select|form-select-wrapper/i.test(classList)) return true;

    const innerTrigger = element.querySelector('[role="combobox"], [aria-haspopup="listbox"], .ant-select-selector, .MuiSelect-select, .select__control');
    if (innerTrigger) return true;

    return false;
  },
  read: (element: Element) => {
    const antItem = element.querySelector('.ant-select-selection-item, .ant-select-selection-placeholder');
    if (antItem && !antItem.classList.contains('ant-select-selection-placeholder')) {
      return antItem.textContent?.trim() || '';
    }
    const muiItem = element.querySelector('.MuiSelect-select');
    if (muiItem) {
      return muiItem.textContent?.trim() || '';
    }
    const reactSelectItem = element.querySelector('.select__single-value');
    if (reactSelectItem) {
      return reactSelectItem.textContent?.trim() || '';
    }
    const input = element.tagName === 'INPUT' ? element as HTMLInputElement : element.querySelector('input');
    if (input && input.value) return input.value;
    
    return element.textContent?.trim() || '';
  },
  write: async (element: Element, data: any) => {
    let valStr: string[] = [];
    let optionValues: string[] = [];
    let optionLabels: string[] = [];
    
    const isMultiple = element.hasAttribute('multiple') || element.classList.contains('q-select--multiple') || Boolean(element.querySelector('.q-field__native[multiple]')) || Array.isArray(data?.modelValue);

    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      if (isMultiple) {
        valStr = data.value ? String(data.value).split(',') : [];
        optionValues = data.optionValue ? String(data.optionValue).split(',') : [];
        optionLabels = data.optionLabel ? String(data.optionLabel).split(',') : [];
      } else {
        valStr = data.value ? [String(data.value)] : [];
        optionValues = data.optionValue ? [String(data.optionValue)] : [];
        optionLabels = data.optionLabel ? [String(data.optionLabel)] : [];
      }
    } else {
      const v = Array.isArray(data) ? data : [data];
      valStr = v.filter(Boolean).map(String);
    }
    
    const candidates = [optionLabels[0], optionValues[0], valStr[0]].filter(Boolean);
    if (candidates.length === 0) return;
    const primaryVal = candidates[0];

    const trigger = element.querySelector('.ant-select-selector, .MuiSelect-select, .select__control, input') || element;

    trigger.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    trigger.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    try { (trigger as HTMLElement).focus(); } catch (e) {}

    trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    trigger.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    const innerInput = element.querySelector('input') as HTMLInputElement;
    if (innerInput && !innerInput.readOnly && !innerInput.disabled) {
      innerInput.value = primaryVal as string;
      innerInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    const findDropdown = (): Element | null => {
      const controlsId = trigger.getAttribute('aria-controls') || trigger.getAttribute('aria-owns') || element.getAttribute('aria-controls') || element.getAttribute('aria-owns');
      if (controlsId) {
        const ctrl = document.getElementById(controlsId);
        if (ctrl) return ctrl;
      }

      const floatingSelectors = [
        '.ant-select-dropdown:not(.ant-select-dropdown-hidden)',
        '.MuiMenu-paper',
        '.MuiPopover-paper',
        '.select__menu',
        '[role="listbox"]',
        '[role="menu"]'
      ];
      for (const sel of floatingSelectors) {
        const matches = Array.from(document.querySelectorAll(sel));
        const visible = matches.find(el => {
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden';
        });
        if (visible) return visible;
      }
      return null;
    };

    let dropdownMenu: Element | null = null;
    await new Promise<void>((resolve) => {
      const check = () => {
        dropdownMenu = findDropdown();
        if (dropdownMenu) {
          resolve();
          return true;
        }
        return false;
      };

      if (check()) return;

      const observer = new MutationObserver(() => {
        if (check()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });

      setTimeout(() => {
        observer.disconnect();
        resolve();
      }, 3000);
    });

    if (!dropdownMenu) {
      dropdownMenu = document.body;
    }

    await new Promise(r => setTimeout(r, 100));

    const optionSelectors = [
      '[role="option"]',
      '.ant-select-item-option-content',
      '.ant-select-item-option',
      '.MuiMenuItem-root',
      '.select__option'
    ];
    
    let options: Element[] = [];
    for (const sel of optionSelectors) {
      const found = Array.from(dropdownMenu.querySelectorAll(sel));
      if (found.length > 0) {
        options = found;
        break;
      }
    }
    if (options.length === 0) {
      options = Array.from(dropdownMenu.querySelectorAll('li, div, button'));
    }

    const normalize = (t: string) => (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const normCandidates = candidates.map(c => normalize(String(c)));

    const targetOption = options.find(opt => {
      const text = normalize(opt.textContent || '');
      return normCandidates.some(c => text === c || text.includes(c));
    });

    if (targetOption) {
      targetOption.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      targetOption.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      
      trigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      trigger.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
      try { (trigger as HTMLElement).blur(); } catch (e) {}
    } else {
      throw new Error(`Option "${primaryVal}" not found in dropdown popover`);
    }
  }
};

export const adapters: FieldAdapter[] = [
  QuasarSelectAdapter,
  QuasarInputAdapter,
  QuasarRadioAdapter,
  QuasarCheckboxAdapter,
  QuasarBtnToggleAdapter,
  QuasarTabAdapter,
  UniversalDropdownAdapter,
  GenericAriaComboboxAdapter,
  NativeSelectAdapter
];

export const registerAdapter = (adapter: FieldAdapter) => {
  adapters.push(adapter);
};

export const getAdapterForElement = (element: Element): FieldAdapter | null => {
  for (const adapter of adapters) {
    if (adapter.detect(element)) {
      return adapter;
    }
  }
  return defaultInputAdapter;
};

const defaultInputAdapter: FieldAdapter = {
  name: 'DefaultInput',
  detect: () => true,
  read: (element: Element) => {
    const inputEl = element.tagName.match(/INPUT|TEXTAREA/) 
      ? element as HTMLInputElement | HTMLTextAreaElement 
      : element.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement;
      
    if (inputEl && (inputEl.type === 'radio' || inputEl.type === 'checkbox')) {
      if (!inputEl.checked) return '';
    }
    
    return inputEl ? (inputEl.value || '') : '';
  },
  write: async (element: Element, data: any) => {
    const inputEl = element.tagName.match(/INPUT|TEXTAREA/) 
      ? element as HTMLInputElement | HTMLTextAreaElement 
      : element.querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement;
      
    if (!inputEl) return;
    
    let valStr = '';
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      valStr = data.value || '';
    } else {
      const v = Array.isArray(data) ? data[0] : data;
      valStr = String(v || '');
    }

    inputEl.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    try { inputEl.focus(); } catch (e) {}

    if (inputEl.type === 'checkbox' || inputEl.type === 'radio') {
      if (!inputEl.checked) {
        inputEl.checked = true;
      }
    } else {
      const prototype = Object.getPrototypeOf(inputEl);
      const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
      if (descriptor && descriptor.set) {
        descriptor.set.call(inputEl, valStr);
      } else {
        inputEl.value = valStr;
      }
    }
    inputEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: valStr }));
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    inputEl.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    try { inputEl.blur(); } catch (e) {}

    // Check if there is an inquiry/lookup action button attached to the field (e.g. in q-field__append or sibling)
    const qField = element.closest('.q-field') || (element.classList.contains('q-field') ? element : null);
    if (qField) {
      qField.dispatchEvent(new Event('input', { bubbles: true }));
      qField.dispatchEvent(new Event('change', { bubbles: true }));
      const appendBtn = qField.querySelector('.q-field__append button, .q-field__append .q-icon[role="button"]') as HTMLElement | null;
      if (appendBtn && !appendBtn.hasAttribute('disabled')) {
        const btnText = (appendBtn.getAttribute('aria-label') || appendBtn.textContent || '').toLowerCase();
        if (btnText.includes('cari') || btnText.includes('search') || btnText.includes('inquiry') || btnText.includes('cek')) {
          appendBtn.click();
        }
      }
    }
    
    // Simulate clicking outside for robust blur detection
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
};
