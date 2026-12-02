import { dlog } from '@/utils/debug';
import { waitForPageIdle, detectPageInquiryError, handlePageModal } from '@/utils/pageState';
import { InPageFeedbackController, type FailedFieldItem } from '@/utils/inPageFeedback';
import type { SavedModalAction } from '@/utils/savedForm';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  async main() {
    try {
      const debugData = await chrome.storage.local.get(['fillkit_debug_mode']);
      const debugMode = debugData.fillkit_debug_mode || false;

      const url = new URL(window.location.href);
      const { getFormScenarios, saveFormScenarios } = require('@/utils/savedForm');
      const store = await getFormScenarios(url.origin, url.pathname, url.hash);
      const scenario = store.scenarios.find((s: any) => s.id === store.activeScenarioId) || store.scenarios[0];
      const savedFields: any[] = scenario ? scenario.fields : [];
      const savedModalActions: SavedModalAction[] = scenario && Array.isArray(scenario.modalActions) ? [...scenario.modalActions] : [];

      const persistModalAction = async (modalSignature: string, buttonText: string) => {
        if (!scenario) return;
        const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const idx = savedModalActions.findIndex((a) => norm(a.modalSignature) === norm(modalSignature));
        if (idx >= 0) {
          savedModalActions[idx].buttonText = buttonText;
        } else {
          savedModalActions.push({ modalSignature, buttonText });
        }
        scenario.modalActions = [...savedModalActions];
        try {
          await saveFormScenarios(url.origin, url.pathname, url.hash, store);
        } catch (err) {
          if (debugMode) dlog('fillSavedForm', 'warn', `Failed to save modal action: ${err}`);
        }
      };

      const removeModalAction = async (modalSignature: string) => {
        if (!scenario) return;
        const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const next = savedModalActions.filter((a) => norm(a.modalSignature) !== norm(modalSignature));
        savedModalActions.length = 0;
        savedModalActions.push(...next);
        scenario.modalActions = [...savedModalActions];
        try {
          await saveFormScenarios(url.origin, url.pathname, url.hash, store);
        } catch {}
      };

      if (debugMode) {
        console.groupCollapsed(`[Fillkit] Fill Form Session (${savedFields.length} fields to process)`);
        dlog('fillSavedForm', 'info', `Starting fill form. Fields: ${savedFields.length}`);
      }

      if (!savedFields || savedFields.length === 0) {
        console.log('No saved fields found for this URL.');
        if (debugMode) console.groupEnd();
        return;
      }

      const { scoreResolver, deepQuerySelectorAll } = require('@/utils/fieldUtils');
      const { getAdapterForElement } = require('@/utils/fieldAdapters');

      const isElementNotWritable = (el: HTMLElement) => {
        const qField = el.classList.contains('q-field') ? el : el.closest('.q-field');
        if (qField) {
          if (qField.classList.contains('q-field--disabled') || qField.classList.contains('q-field--readonly')) return true;
          return false;
        }

        const input = (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
          ? (el as HTMLInputElement)
          : (el.querySelector('input, textarea') as HTMLInputElement);
        if (input && (input.disabled || input.readOnly)) return true;

        if ((el as any).disabled || (el as any).readOnly) return true;
        if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return true;
        if (el.hasAttribute('readonly') || el.getAttribute('aria-readonly') === 'true') return true;
        if (el.classList.contains('disabled')) return true;
        if (el.classList.contains('readonly')) return true;

        return false;
      };

      const getElement = (field: any): { el: HTMLElement | null; ambiguous?: boolean; log?: string } => {
        const rawInputsAll = deepQuerySelectorAll<HTMLElement>(
          'input:not([type="hidden"]), select, textarea, [role="combobox"], [aria-haspopup="listbox"], .ant-select, .MuiSelect-root, .select__control, .q-select, .q-field, .q-radio, .q-checkbox, .q-btn-toggle, .q-tab'
        );

        const getRoots = (inputs: HTMLElement[]) =>
          Array.from(
            new Set(
              inputs.map((el) => {
                if (el.closest('.q-radio')) return el.closest('.q-radio') as HTMLElement;
                if (el.closest('.q-checkbox')) return el.closest('.q-checkbox') as HTMLElement;
                if (el.closest('.q-btn-toggle')) return el.closest('.q-btn-toggle') as HTMLElement;
                if (el.closest('.q-tab')) return el.closest('.q-tab') as HTMLElement;
                return (el.closest('.q-field') as HTMLElement) || el;
              })
            )
          );

        let rawInputsForm = rawInputsAll;
        if (field.formIndex !== undefined && field.formIndex >= 0) {
          const forms = Array.from(document.querySelectorAll('form'));
          const targetForm = forms[field.formIndex];
          if (targetForm) {
            rawInputsForm = rawInputsAll.filter((el) => el.closest('form') === targetForm);
          }
        }

        const resolveWithWritablePriority = (roots: HTMLElement[]) => {
          const writableRoots = roots.filter((r) => !isElementNotWritable(r));
          if (writableRoots.length > 0) {
            const wRes = scoreResolver(field, writableRoots);
            if (wRes.el) return wRes;
          }
          return scoreResolver(field, roots);
        };

        let res = resolveWithWritablePriority(getRoots(rawInputsForm));
        if (!res.el && rawInputsForm.length < rawInputsAll.length) {
          res = resolveWithWritablePriority(getRoots(rawInputsAll));
        }
        if (res.el || res.ambiguous) return res;

        if (field.id) {
          const el = document.getElementById(field.id);
          if (el) return { el, log: 'Resolved by legacy ID' };
        }
        if (field.index !== undefined) {
          const inputs = document.querySelectorAll('input, textarea, select');
          if (field.index < inputs.length) {
            return { el: inputs[field.index] as HTMLElement, log: 'Resolved by legacy index' };
          }
        }

        return res;
      };

      const waitForElement = (field: any, timeout = 15000): Promise<HTMLElement | null> => {
        return new Promise((resolve, reject) => {
          const check = () => {
            const { el, ambiguous, log } = getElement(field);
            const displayName = field.contextLabel || field.label || field.name || field.placeholder || 'Unknown field';

            if (ambiguous) {
              if (debugMode) dlog('fillSavedForm', 'warn', `Resolving "${displayName}": Ambiguous - ${log}`);
              return { done: true, el: null, error: new Error('ambiguous: 2 or more candidates found') };
            }
            if (el && !isElementNotWritable(el)) {
              if (debugMode) dlog('fillSavedForm', 'info', `Resolving "${displayName}": Found - ${log}`);
              return { done: true, el };
            }
            return { done: false, error: null };
          };

          const initial = check();
          if (initial.done) {
            if (initial.error) return reject(initial.error);
            return resolve(initial.el || null);
          }

          const observer = new MutationObserver(() => {
            const res = check();
            if (res.done) {
              observer.disconnect();
              if (res.error) reject(res.error);
              else resolve(res.el || null);
            }
          });

          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['disabled', 'readonly', 'style', 'class', 'aria-disabled', 'aria-readonly']
          });

          setTimeout(() => {
            observer.disconnect();
            const res = check();
            if (res.error) reject(res.error);
            else resolve(res.el || null);
          }, timeout);
        });
      };

      const addHighlight = (element: HTMLElement) => {
        const originalOutline = element.style.outline;
        const originalTransition = element.style.transition;

        element.style.transition = 'outline 0.3s ease';
        element.style.outline = '2px solid #0F766E';
        element.style.outlineOffset = '2px';

        setTimeout(() => {
          element.style.outline = originalOutline;
          setTimeout(() => {
            element.style.transition = originalTransition;
          }, 300);
        }, 2000);
      };

      const isTopWindow = window.self === window.top;
      const feedback = isTopWindow ? new InPageFeedbackController() : null;
      if (feedback) {
        await feedback.init();
      }

      const processPageModalIfPresent = async () => {
        const modalRes = await handlePageModal({
          savedActions: savedModalActions,
          maxWaitMs: 60000,
          onWaitingUser: (signature, skipWait) => {
            if (debugMode) dlog('fillSavedForm', 'info', `Paused for page modal: ${signature}`);
            feedback?.showModalToast({
              mode: 'paused',
              modalTitle: signature,
              onSkip: skipWait
            });
          },
          onAutoClicked: (signature, buttonText) => {
            if (debugMode) dlog('fillSavedForm', 'info', `Auto-clicked "${buttonText}" on modal "${signature}"`);
            feedback?.showModalToast(
              {
                mode: 'auto',
                modalTitle: signature,
                buttonText,
                onUndo: () => {
                  removeModalAction(signature);
                }
              },
              2600
            );
          }
        });

        if (modalRes.handled === 'learned' && modalRes.signature && modalRes.buttonText) {
          await persistModalAction(modalRes.signature, modalRes.buttonText);
          if (debugMode) dlog('fillSavedForm', 'info', `Learned modal action: "${modalRes.buttonText}" for "${modalRes.signature}"`);
          feedback?.showModalToast(
            {
              mode: 'auto',
              modalTitle: modalRes.signature,
              buttonText: modalRes.buttonText,
              onUndo: () => {
                if (modalRes.signature) removeModalAction(modalRes.signature);
              }
            },
            2200
          );
          await waitForPageIdle({ initialDelayMs: 150, maxWaitMs: 15000, settleDelayMs: 250 });
        } else if (modalRes.handled === 'auto') {
          await waitForPageIdle({ initialDelayMs: 150, maxWaitMs: 15000, settleDelayMs: 250 });
        }
      };

      const executeFillRun = async (fieldsToProcess: any[]) => {
        const total = fieldsToProcess.length;
        const startTime = Date.now();
        let remainingFields = [...fieldsToProcess];
        let filledCount = 0;
        let failedFieldObjects: any[] = [];
        let failedItems: FailedFieldItem[] = [];
        let lastDetectedPageAlert: string | null = null;
        const MAX_PASSES = 3;

        const fieldDisplayName = (f: any) =>
          f.contextLabel || f.label || f.name || f.placeholder || f.id || 'Unknown field';

        for (let pass = 1; pass <= MAX_PASSES && remainingFields.length > 0; pass++) {
          if (debugMode) {
            dlog('fillSavedForm', 'info', `Starting fill Pass ${pass}/${MAX_PASSES} with ${remainingFields.length} fields`);
          }

          const nextRemaining: any[] = [];
          let filledInThisPass = 0;

          for (const field of remainingFields) {
            const label = fieldDisplayName(field);

            // Wait for any active page loading overlay and handle any blocking modal before touching the next field
            await waitForPageIdle({
              initialDelayMs: 0,
              maxWaitMs: 15000,
              onWaiting: () => {
                feedback?.showProgressToast({
                  title: 'Waiting for page inquiry...',
                  subtitle: `Paused while page loading finishes before ${label}`,
                  badge: `${filledCount} / ${total}`,
                  percent: (filledCount / Math.max(1, total)) * 100,
                  variant: 'accent'
                });
              }
            });
            await processPageModalIfPresent();

            if (pass > 1) {
              feedback?.showProgressToast({
                title: `Retrying locked field (${pass}/${MAX_PASSES})`,
                subtitle: `${label}: waiting for field or options`,
                badge: `PASS ${pass}`,
                percent: (filledCount / Math.max(1, total)) * 100,
                variant: 'accent'
              });
            } else {
              feedback?.showProgressToast({
                title: 'Applying autofill...',
                subtitle: `Filling ${label}`,
                badge: `${filledCount} / ${total}`,
                percent: (filledCount / Math.max(1, total)) * 100,
                variant: 'accent'
              });
            }

            let el: HTMLElement | null = null;
            try {
              const timeoutMs = pass === 1 ? 3000 : 6000;
              el = await waitForElement(field, timeoutMs);
              if (!el) {
                if (pass < MAX_PASSES) {
                  nextRemaining.push(field);
                  continue;
                }
                throw new Error('Element not found on page after 3 retries');
              }
              if (isElementNotWritable(el)) {
                if (pass < MAX_PASSES) {
                  if (debugMode) dlog('fillSavedForm', 'info', `Field locked, deferring to next pass: ${label}`);
                  nextRemaining.push(field);
                  continue;
                }
                throw new Error('Remained disabled or readonly after 3 retries');
              }

              const adapter = getAdapterForElement(el);
              if (adapter) {
                const startFill = Date.now();
                field.__debugMode = debugMode;
                await adapter.write(el, field);
                const dur = Date.now() - startFill;
                if (debugMode) {
                  dlog('fillSavedForm', 'info', `Field filled successfully (Pass ${pass})`, {
                    name: label,
                    adapter: adapter.name,
                    durationMs: dur,
                    value: field.value
                  });
                }
                addHighlight(el);
                filledCount++;
                filledInThisPass++;

                // Wait for any inquiry triggered by this field to finish before proceeding
                const idleRes = await waitForPageIdle({
                  initialDelayMs: 150,
                  maxWaitMs: 15000,
                  settleDelayMs: 250,
                  onWaiting: () => {
                    feedback?.showProgressToast({
                      title: 'Waiting for page inquiry...',
                      subtitle: `Paused while loading finishes after ${label}`,
                      badge: `${filledCount} / ${total}`,
                      percent: (filledCount / Math.max(1, total)) * 100,
                      variant: 'accent'
                    });
                  }
                });

                if (idleRes.timedOut && debugMode) {
                  dlog('fillSavedForm', 'warn', `Page loading overlay timed out (15s) after filling ${label}`);
                }

                // If filling this field opened a confirmation modal, pause & learn or auto-click
                await processPageModalIfPresent();

                // Check if the inquiry produced a visible negative error notification
                const detectedErr = detectPageInquiryError();
                if (detectedErr) {
                  lastDetectedPageAlert = detectedErr;
                  if (debugMode) dlog('fillSavedForm', 'warn', `Detected page inquiry alert: ${detectedErr}`);
                }
              }
            } catch (err: any) {
              if (pass < MAX_PASSES) {
                nextRemaining.push(field);
              } else {
                if (debugMode) dlog('fillSavedForm', 'error', `Failed to fill field ${label}`, { error: err.message });
                failedFieldObjects.push(field);
                failedItems.push({
                  name: label,
                  reason: err.message || 'Unknown error'
                });
              }
            }
          }

          remainingFields = nextRemaining;
          if (remainingFields.length > 0 && pass < MAX_PASSES) {
            // Wait for any in-flight loading before starting next retry pass
            await waitForPageIdle({ initialDelayMs: 250, maxWaitMs: 15000, settleDelayMs: 300 });
            const detectedErr = detectPageInquiryError();
            if (detectedErr) lastDetectedPageAlert = detectedErr;

            // If nothing succeeded in this pass and no loading was active, wait briefly then retry up to MAX_PASSES
            if (filledInThisPass === 0) {
              await new Promise((r) => setTimeout(r, 800));
            }
          }
        }

        // Capture any fields still left over
        for (const f of remainingFields) {
          const label = fieldDisplayName(f);
          if (!failedItems.some((x) => x.name === label)) {
            failedFieldObjects.push(f);
            failedItems.push({
              name: label,
              reason: 'Remained disabled, locked, or unresponsive after 3 retries'
            });
          }
        }

        // Final check for page inquiry error
        const finalAlert = detectPageInquiryError();
        if (finalAlert) lastDetectedPageAlert = finalAlert;

        const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);

        if (debugMode) {
          dlog('fillSavedForm', 'info', `Fill complete. Filled: ${filledCount}/${total}, Failed: ${failedItems.length}, PageAlert: ${lastDetectedPageAlert || 'none'}`);
        }

        if (feedback) {
          if (failedItems.length > 0 || lastDetectedPageAlert) {
            feedback.showErrorPopup({
              failedFields: failedItems,
              pageAlert: lastDetectedPageAlert,
              onRetryFailed:
                failedFieldObjects.length > 0
                  ? () => {
                      executeFillRun(failedFieldObjects);
                    }
                  : undefined
            });
          } else if (filledCount > 0) {
            feedback.showProgressToast(
              {
                title: 'Autofill complete',
                subtitle: `All ${filledCount} recorded ${filledCount === 1 ? 'field' : 'fields'} populated in ${elapsedSec}s`,
                badge: `${filledCount} / ${total}`,
                percent: 100,
                variant: 'success'
              },
              3200
            );
          } else {
            feedback.destroy();
          }
        }
      };

      await executeFillRun(savedFields);

      if (debugMode) {
        console.groupEnd();
      }
    } catch (e) {
      console.error('Fill saved form failed:', e);
    }
  }
});
