import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filenameFromResponse, formatFileSize, sanitizeFilename, saveBlob } from './supplier-file-download';

function response(disposition: string | null): HttpResponse<Blob> {
  return new HttpResponse({
    body: new Blob(['x']),
    headers: disposition ? new HttpHeaders({ 'Content-Disposition': disposition }) : new HttpHeaders(),
  });
}

describe('supplier file download helpers', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the file name of the Content-Disposition header', () => {
    expect(filenameFromResponse(response('attachment; filename="durc 2030.pdf"'), 'fallback')).toBe('durc 2030.pdf');
    expect(filenameFromResponse(response('attachment; filename=doc.xml'), 'fallback')).toBe('doc.xml');
  });

  it('uses the fallback without a header', () => {
    expect(filenameFromResponse(response(null), 'fallback.pdf')).toBe('fallback.pdf');
  });

  it('keeps a file name from steering the file to another place', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(sanitizeFilename('a\u0000b:c*.pdf')).toBe('a_b_c_.pdf');
    expect(sanitizeFilename('...')).toBe('download');
    expect(sanitizeFilename('x'.repeat(300))).toHaveLength(200);
  });

  it('formats sizes', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatFileSize(null)).toBe('');
    expect(formatFileSize(-1)).toBe('');
  });

  it('saves a blob through a temporary link that is removed again', () => {
    const create = vi.fn().mockReturnValue('blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    saveBlob(new Blob(['x']), 'a/b.pdf');
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
