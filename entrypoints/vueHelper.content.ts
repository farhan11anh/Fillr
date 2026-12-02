export default defineContentScript({
  matches: ['<all_urls>'],
  world: 'MAIN',
  runAt: 'document_idle',
  main() {
    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.type !== 'FILLR_VUE_RPC_REQ') {
        return;
      }
      
      const { messageId, action, targetId, value } = event.data;
      
      try {
        const el = document.getElementById(targetId);
        if (!el) throw new Error('Element not found');
        
        let current: any = el;
        let instance = null;
        while (current) {
          if (current.__vueParentComponent) {
            instance = current.__vueParentComponent;
            let comp = instance;
            while (comp) {
              if (comp.type?.name === 'QSelect' || comp.type?.name === 'QInput') {
                instance = comp;
                break;
              }
              comp = comp.parent;
            }
            break;
          }
          current = current.parentElement;
        }

        if (!instance) {
          throw new Error('Vue instance not found');
        }

        if (action === 'GET_MODEL') {
          const val = instance.props?.modelValue;
          let safeVal = null;
          if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean' || Array.isArray(val)) {
            safeVal = val;
          } else if (typeof val === 'object') {
            try {
               safeVal = JSON.parse(JSON.stringify(val));
            } catch (e) {
               safeVal = null;
            }
          }
          
          window.postMessage({ type: 'FILLR_VUE_RPC_RES', messageId, success: true, data: safeVal }, '*');
        } else if (action === 'SET_MODEL') {
          if (typeof instance.props?.['onUpdate:modelValue'] === 'function') {
             try {
               instance.props['onUpdate:modelValue'](value);
             } catch (e) {}
             if (typeof instance.emit === 'function') {
               try { instance.emit('update:modelValue', value); } catch (e) {}
               try { instance.emit('change', value); } catch (e) {}
             }
             window.postMessage({ type: 'FILLR_VUE_RPC_RES', messageId, success: true }, '*');
          } else if (typeof instance.emit === 'function') {
             try { instance.emit('update:modelValue', value); } catch (e) {}
             window.postMessage({ type: 'FILLR_VUE_RPC_RES', messageId, success: true }, '*');
          } else {
             throw new Error('Setter onUpdate:modelValue not found');
          }
        } else if (action === 'SHOW_POPUP') {
          const comp = instance.proxy || instance.exposed || instance;
          if (typeof comp?.showPopup === 'function') {
            try { comp.showPopup(); } catch (e) {}
          }
          if (typeof comp?.focus === 'function') {
            try { comp.focus(); } catch (e) {}
          }
          window.postMessage({ type: 'FILLR_VUE_RPC_RES', messageId, success: true }, '*');
        }
      } catch (err: any) {
        window.postMessage({ type: 'FILLR_VUE_RPC_RES', messageId, success: false, error: err.message }, '*');
      }
    });
  },
});
