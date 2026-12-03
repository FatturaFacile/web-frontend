import { describe, expect, it } from 'vitest';
import { teleworkLevel, teleworkLevelColor, teleworkLevelTagColor } from './frontier-telework-level';

describe('teleworkLevel', () => {
  it.each([
    [0, 'ok'],
    [19.9, 'ok'],
    [20, 'warning'],
    [22.9, 'warning'],
    [23, 'critical'],
    [24.9, 'critical'],
    [25, 'breach'],
    [25.1, 'breach'],
  ] as const)('maps %s%% to %s', (ratio, level) => {
    expect(teleworkLevel(ratio)).toBe(level);
  });

  it('honours the thresholds sent by the API', () => {
    expect(teleworkLevel(10, { warning: 10, critical: 12, breach: 15 })).toBe('warning');
  });

  it('colours every level', () => {
    expect(teleworkLevelColor('ok')).toBe('#52c41a');
    expect(teleworkLevelColor('warning')).toBe('#faad14');
    expect(teleworkLevelColor('critical')).toBe('#fa8c16');
    expect(teleworkLevelColor('breach')).toBe('#f5222d');
    expect(teleworkLevelTagColor('breach')).toBe('error');
  });
});
