import { describe, expect, it } from 'vitest';
import { decodeText, insertField, mergeFields } from './mail-merge-state';

describe('mail merge state', () => {
  it('offers the columns of the list and the built-in fields once', () => {
    const list = {
      columns: [
        { name: 'name', header: 'Name' },
        { name: 'email', header: 'E-mail' },
      ],
    };

    expect(mergeFields(list as never)).toEqual(['name', 'email', 'campaign_name', 'date']);
    expect(mergeFields(null)).toEqual(['email', 'campaign_name', 'date']);
  });

  it('inserts a field over the selection', () => {
    expect(insertField('Hello X!', 'name', 6, 7)).toEqual({
      text: 'Hello {{name}}!',
      caret: 14,
    });
  });

  it('decodes UTF-8 and Windows-1252 files', () => {
    const utf8 = new TextEncoder().encode('\uFEFFZürich').buffer;
    const windows = new Uint8Array([0x5a, 0xfc, 0x72, 0x69, 0x63, 0x68]).buffer;

    expect(decodeText(utf8 as ArrayBuffer)).toBe('Zürich');
    expect(decodeText(windows)).toBe('Zürich');
  });
});
