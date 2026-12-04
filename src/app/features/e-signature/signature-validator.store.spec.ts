import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectronicSignatureApiService, EsigTrustListStatus, EsigValidationReport } from '@core';
import { SignatureValidatorStore } from './signature-validator.store';

const REPORT: EsigValidationReport = {
  file_name: 'contract.pdf',
  file_sha256: 'a'.repeat(64),
  is_valid: true,
  signature_format: 'PAdES',
  signature_level_detected: 'FEQ',
  integrity_intact: true,
  timestamp_valid: true,
  jurisdiction_compliance: { eidas: true, zertes: false },
  signers: [],
  warnings: [],
};

const TRUST: EsigTrustListStatus[] = [
  { source: 'eu_lotl', anchors_count: 150, synced_at: '2026-12-01T08:00:00Z' },
  { source: 'zertes_tsl', anchors_count: 6, synced_at: null },
];

describe('SignatureValidatorStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof SignatureValidatorStore>;

  beforeEach(() => {
    api = {
      validateFile: vi.fn(() => of({ data: REPORT })),
      getTrustLists: vi.fn(() => of({ data: TRUST })),
      syncTrustLists: vi.fn(() =>
        of({ data: TRUST.map((list) => ({ ...list, synced_at: 'now' })) }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        SignatureValidatorStore,
        { provide: ElectronicSignatureApiService, useValue: api },
      ],
    });
    store = TestBed.inject(SignatureValidatorStore);
  });

  it('loads the status of the trust lists', async () => {
    await store.init();

    expect(store.trustLists()).toEqual(TRUST);
    expect(store.trustLoading()).toBe(false);
    expect(store.trustError()).toBeNull();
  });

  it('keeps the translation key when the trust lists cannot be read', async () => {
    api['getTrustLists'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'generic' } })),
    );

    await store.init();

    expect(store.trustError()).toBe('signatures.error.generic');
    expect(store.trustLists()).toEqual([]);
  });

  it('validates a supported file and keeps the report', async () => {
    const file = new File(['%PDF'], 'contract.pdf');

    const outcome = await store.validate(file);

    expect(outcome.ok).toBe(true);
    expect(api['validateFile']).toHaveBeenCalledWith(file);
    expect(store.report()?.signature_level_detected).toBe('FEQ');
    expect(store.file()).toBe(file);
    expect(store.validating()).toBe(false);
  });

  it('refuses an unsupported or oversized file without calling the API', async () => {
    const wrongFormat = await store.validate(new File(['x'], 'notes.docx'));

    expect(wrongFormat.ok).toBe(false);
    expect(store.error()).toBe('signatures.validator.problemFormat');
    expect(api['validateFile']).not.toHaveBeenCalled();

    const big = new File(['x'], 'big.pdf');
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 });
    await store.validate(big);

    expect(store.error()).toBe('signatures.validator.problemSize');
    expect(store.report()).toBeNull();
  });

  it('keeps the translation key of a refusal and drops the previous report', async () => {
    await store.validate(new File(['%PDF'], 'a.pdf'));
    api['validateFile'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'unsupported_format' } }),
      ),
    );

    const outcome = await store.validate(new File(['%PDF'], 'b.pdf'));

    expect(outcome.ok).toBe(false);
    expect(store.error()).toBe('signatures.error.unsupported_format');
    expect(store.report()).toBeNull();
    expect(store.validating()).toBe(false);
  });

  it('resets the file, the report and the error', async () => {
    await store.validate(new File(['%PDF'], 'a.pdf'));

    store.reset();

    expect(store.file()).toBeNull();
    expect(store.report()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('synchronises the trust lists and shows the new state', async () => {
    const outcome = await store.syncTrustLists();

    expect(outcome.ok).toBe(true);
    expect(api['syncTrustLists']).toHaveBeenCalledOnce();
    expect(store.trustLists().every((list) => list.synced_at === 'now')).toBe(true);
    expect(store.syncing()).toBe(false);
  });

  it('reports a refused synchronisation', async () => {
    api['syncTrustLists'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'forbidden' } })),
    );

    const outcome = await store.syncTrustLists();

    expect(outcome.ok).toBe(false);
    expect(store.trustError()).toBe('signatures.error.forbidden');
    expect(store.syncing()).toBe(false);
  });
});
