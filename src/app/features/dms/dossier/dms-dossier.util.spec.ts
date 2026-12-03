import { describe, expect, it } from 'vitest';
import {
  DMS_DOSSIER_ENTITY_TYPES,
  DMS_UPLOAD_MAX_BYTES,
  extensionOf,
  formatBytes,
  highlightSegments,
  isImage,
  isInlinePreviewable,
  ocrColor,
  signatureColor,
  uploadRejection,
  uploadStatusOf,
  usagePercent,
  usageStatus,
} from './dms-dossier.util';

describe('dms dossier util', () => {
  describe('formatBytes', () => {
    it('scales to the right unit', () => {
      expect(formatBytes(0)).toBe('0 B');
      expect(formatBytes(512)).toBe('512 B');
      expect(formatBytes(1536)).toBe('1.5 KB');
      expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
      expect(formatBytes(5 * 1024 ** 3)).toBe('5.0 GB');
    });

    it('shows a dash for a missing or invalid size', () => {
      expect(formatBytes(null)).toBe('—');
      expect(formatBytes(undefined)).toBe('—');
      expect(formatBytes(-1)).toBe('—');
      expect(formatBytes(Number.NaN)).toBe('—');
    });
  });

  describe('highlightSegments', () => {
    it('splits the excerpt into plain and marked parts', () => {
      const segments = highlightSegments({
        text: '… scadenza venerdi prossimo, scadenza fissa',
        ranges: [
          { start: 2, length: 8 },
          { start: 29, length: 8 },
        ],
      });

      expect(segments).toEqual([
        { text: '… ', mark: false },
        { text: 'scadenza', mark: true },
        { text: ' venerdi prossimo, ', mark: false },
        { text: 'scadenza', mark: true },
        { text: ' fissa', mark: false },
      ]);
      expect(segments.map((segment) => segment.text).join('')).toBe('… scadenza venerdi prossimo, scadenza fissa');
    });

    it('returns the whole text when nothing is marked', () => {
      expect(highlightSegments({ text: 'plain', ranges: [] })).toEqual([{ text: 'plain', mark: false }]);
    });

    it('ignores overlapping and out-of-range marks instead of repeating text', () => {
      const segments = highlightSegments({
        text: 'abcdef',
        ranges: [
          { start: 1, length: 3 },
          { start: 2, length: 2 },
          { start: 40, length: 5 },
        ],
      });

      expect(segments.map((segment) => segment.text).join('')).toBe('abcdef');
      expect(segments.filter((segment) => segment.mark)).toEqual([{ text: 'bcd', mark: true }]);
    });

    it('is safe for text that looks like markup because it never builds HTML', () => {
      const segments = highlightSegments({ text: '<img src=x onerror=alert(1)>', ranges: [{ start: 1, length: 3 }] });

      expect(segments.map((segment) => segment.text).join('')).toBe('<img src=x onerror=alert(1)>');
    });
  });

  describe('storage usage', () => {
    it('is the share of the quota in use, capped at 100', () => {
      expect(usagePercent({ quota_bytes: 1000, physical_bytes: 250 })).toBe(25);
      expect(usagePercent({ quota_bytes: 1000, physical_bytes: 5000 })).toBe(100);
    });

    it('is zero without a quota or without data', () => {
      expect(usagePercent({ quota_bytes: null, physical_bytes: 250 })).toBe(0);
      expect(usagePercent({ quota_bytes: 0, physical_bytes: 250 })).toBe(0);
      expect(usagePercent(null)).toBe(0);
    });

    it('turns the progress bar red when full and highlights it near the limit', () => {
      expect(usageStatus({ is_full: true, is_near_limit: true })).toBe('exception');
      expect(usageStatus({ is_full: false, is_near_limit: true })).toBe('active');
      expect(usageStatus({ is_full: false, is_near_limit: false })).toBe('normal');
      expect(usageStatus(null)).toBe('normal');
    });
  });

  describe('badges', () => {
    it('colours the signature states', () => {
      expect(signatureColor('signed')).toBe('success');
      expect(signatureColor('pending')).toBe('processing');
      expect(signatureColor('declined')).toBe('error');
      expect(signatureColor('expired')).toBe('error');
      expect(signatureColor('none')).toBe('default');
      expect(signatureColor(undefined)).toBe('default');
    });

    it('colours the OCR states', () => {
      expect(ocrColor('completed')).toBe('success');
      expect(ocrColor('queued')).toBe('processing');
      expect(ocrColor('processing')).toBe('processing');
      expect(ocrColor('failed')).toBe('error');
      expect(ocrColor(null)).toBe('default');
    });
  });

  describe('previews', () => {
    it('shows PDF and images inline and nothing else', () => {
      expect(isInlinePreviewable('application/pdf')).toBe(true);
      expect(isInlinePreviewable('image/png')).toBe(true);
      expect(isInlinePreviewable('application/zip')).toBe(false);
      expect(isInlinePreviewable(null)).toBe(false);
      expect(isImage('image/webp')).toBe(true);
      expect(isImage('application/pdf')).toBe(false);
    });
  });

  describe('uploads', () => {
    it('reads the extension in lowercase', () => {
      expect(extensionOf('Contract.PDF')).toBe('pdf');
      expect(extensionOf('archive.tar.gz')).toBe('gz');
      expect(extensionOf('noextension')).toBe('');
    });

    it('accepts the formats the API accepts and refuses the others', () => {
      expect(uploadRejection({ name: 'scan.WEBP', size: 10 })).toBeNull();
      expect(uploadRejection({ name: 'mail.eml', size: 10 })).toBeNull();
      expect(uploadRejection({ name: 'run.exe', size: 10 })).toBe('dmsDossier.upload.rejectedType');
      expect(uploadRejection({ name: 'huge.pdf', size: DMS_UPLOAD_MAX_BYTES + 1 })).toBe('dmsDossier.upload.rejectedSize');
      expect(uploadRejection({ name: 'exact.pdf', size: DMS_UPLOAD_MAX_BYTES })).toBeNull();
    });

    it('treats a missing result as a failed upload', () => {
      expect(uploadStatusOf(undefined)).toBe('failed');
      expect(
        uploadStatusOf({ file_name: 'a.pdf', status: 'duplicate', document_id: null, existing_document_id: 'x', message: null }),
      ).toBe('duplicate');
    });
  });

  it('covers every record type the dossier panels are mounted on', () => {
    expect(DMS_DOSSIER_ENTITY_TYPES).toEqual(
      expect.arrayContaining(['contact', 'supplier', 'sales_order', 'project', 'employee', 'quote', 'invoice']),
    );
  });
});
