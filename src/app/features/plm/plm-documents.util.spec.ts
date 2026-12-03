import { describe, expect, it } from 'vitest';
import { DOCUMENT_STATUS_COLORS, formatBytes } from './plm.util';

describe('PLM technical document helpers', () => {
  it('formats file sizes in the largest fitting unit', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });

  it('colours every document status of the lifecycle', () => {
    expect(Object.keys(DOCUMENT_STATUS_COLORS).sort()).toEqual(['approved', 'draft', 'in_review', 'obsolete']);
    expect(DOCUMENT_STATUS_COLORS['approved']).toBe('green');
  });
});
