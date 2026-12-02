import { describe, it, expect, beforeEach, vi } from 'vitest';
import { normalizeUrlPath, normalizeUrlHash, getPatternFormKey, saveFormScenarios, getFormScenarios } from '../utils/savedForm';

describe('savedForm URL normalization and pattern matching', () => {
  beforeEach(() => {
    const storage: Record<string, any> = {};
    (global as any).chrome = {
      storage: {
        local: {
          get: vi.fn(async (keys: string[]) => {
            const res: Record<string, any> = {};
            keys.forEach(k => {
              if (storage[k] !== undefined) res[k] = storage[k];
            });
            return res;
          }),
          set: vi.fn(async (items: Record<string, any>) => {
            Object.assign(storage, items);
          })
        }
      }
    };
  });

  it('normalizes numeric segments in path', () => {
    expect(normalizeUrlPath('/customer/101/edit')).toBe('/customer/:id/edit');
    expect(normalizeUrlPath('/customer/102/edit')).toBe('/customer/:id/edit');
  });

  it('normalizes UUID in path', () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440000';
    expect(normalizeUrlPath(`/orders/${uuid}/detail`)).toBe('/orders/:id/detail');
  });

  it('normalizes hash paths in SPA hash routing', () => {
    expect(normalizeUrlHash('#/customer/101/edit')).toBe('#/customer/:id/edit');
    expect(normalizeUrlHash('#/monetary/new-rtgs')).toBe('#/monetary/new-rtgs');
  });

  it('produces consistent pattern key across different domains', () => {
    const keyDev = getPatternFormKey('/app-rtgs-v2/', '#/monetary/new-rtgs');
    const keyStaging = getPatternFormKey('/app-rtgs-v2/', '#/monetary/new-rtgs');
    expect(keyDev).toBe(keyStaging);
    expect(keyDev).toBe('fillkit_pattern_/app-rtgs-v2/#/monetary/new-rtgs');
  });

  it('saves and resolves scenario across dynamic IDs and different domains', async () => {
    const dummyStore = {
      activeScenarioId: 'default',
      scenarios: [
        {
          id: 'default',
          name: 'Skenario RTGS',
          fields: [{ id: 'amount', name: 'amount', testId: '', label: 'Amount', type: 'text', index: 0, value: '5000000' }]
        }
      ]
    };

    // Save on dev with ID 101
    await saveFormScenarios('https://nds-dev.bri.co.id', '/customer/101/edit', '#/tab1', dummyStore as any);

    // Query on staging with ID 102
    const result = await getFormScenarios('https://nds-dev.staging.co.id', '/customer/102/edit', '#/tab1');
    expect(result.scenarios[0].fields.length).toBe(1);
    expect(result.scenarios[0].fields[0].value).toBe('5000000');
  });
});
