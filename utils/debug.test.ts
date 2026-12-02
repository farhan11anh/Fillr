import { describe, it, expect } from 'vitest';
import { dlog, getLogs, clearLogs, redactData } from './debug';

describe('debug logger', () => {
  it('should redact sensitive fields and truncate logs to 500', () => {
    clearLogs();
    
    dlog('test', 'info', 'Test message 1', { name: 'field1', value: 'secret123', password: 'my-password' });
    
    const logs = getLogs();
    expect(logs.length).toBe(1);
    
    const data = logs[0].data;
    expect(data.name).toBe('field1');
    expect(data.value).toBe('[String length 9]');
    expect(data.password).toBe('[REDACTED PASSWORD]');
    
    for (let i = 0; i < 600; i++) {
      dlog('test', 'info', `Msg ${i}`);
    }
    
    const finalLogs = getLogs();
    expect(finalLogs.length).toBe(500);
    expect(finalLogs[0].message).toBe('Msg 100');
  });
});
