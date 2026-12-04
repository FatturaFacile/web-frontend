import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BULK_POLL_INTERVAL_MS } from '../data-access/operation-poller';
import { CATALOG, operation, preview, upload } from '../testing/bulk-operations.fixtures';
import { BulkCatalogStore } from './bulk-catalog.store';
import { BulkImportStore, uploadRefusalKey } from './bulk-import.store';

describe('BulkImportStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let actions: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof BulkImportStore>;

  async function setup(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        BulkImportStore,
        { provide: BulkOperationsApi, useValue: api },
        { provide: BulkOperationActions, useValue: actions },
        { provide: I18nService, useValue: { currentLanguage: () => 'it' } },
      ],
    });
    await TestBed.inject(BulkCatalogStore).load();
    store = TestBed.inject(BulkImportStore);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      getCatalog: vi.fn(() => of(CATALOG)),
      uploadImport: vi.fn(() => of(upload())),
      previewImport: vi.fn(() => of(preview())),
      startImport: vi.fn(() => of(operation({ status: 'processing' }))),
      getOperation: vi.fn(),
    };
    actions = {
      downloadTemplate: vi.fn(() => Promise.resolve()),
      rollback: vi.fn(),
    };
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('refuses files of another type or above 50 MB before sending them', () => {
    expect(uploadRefusalKey({ name: 'a.csv', size: 10 })).toBeNull();
    expect(uploadRefusalKey({ name: 'a.XLSX', size: 10 })).toBeNull();
    expect(uploadRefusalKey({ name: 'a.txt', size: 10 })).toBeNull();
    expect(uploadRefusalKey({ name: 'a.pdf', size: 10 })).toBe('BULKUI.error.fileType');
    expect(uploadRefusalKey({ name: 'a.csv', size: 50 * 1024 * 1024 + 1 })).toBe(
      'BULKUI.error.fileSize',
    );
  });

  it('uploads the file, pre-fills the mapping from the suggestion and moves to step 2', async () => {
    await setup();
    store.selectEntity('customers');
    expect(store.step()).toBe(0);
    expect(store.canUpload()).toBe(true);

    const file = new File(['x'], 'customers.csv');
    expect(await store.uploadFile(file)).toBe(true);

    expect(api['uploadImport']).toHaveBeenCalledWith('customers', file);
    expect(store.step()).toBe(1);
    expect(store.mapping()).toEqual(upload().suggested_mapping);
    expect(store.delimiter()).toBe(';');
    expect(store.encoding()).toBe('UTF-8');
    expect(store.normalizations()).toEqual(['trim', 'vat_format', 'iban_format']);
    expect(store.canPreview()).toBe(true);
  });

  it('stays on step 1 and shows the API message when the upload is refused', async () => {
    api['uploadImport'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { message: 'Invalid', errors: { file: ['Broken file.'] } },
          }),
      ),
    );
    await setup();
    store.selectEntity('customers');

    expect(await store.uploadFile(new File(['x'], 'c.csv'))).toBe(false);

    expect(store.step()).toBe(0);
    expect(store.uploading()).toBe(false);
    expect(store.feedback()).toEqual({
      type: 'error',
      key: 'BULKUI.error.upload',
      text: 'Broken file.',
    });
  });

  it('needs every required field mapped exactly once before the preview', async () => {
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));

    store.setMapping('Ragione sociale', null);
    expect(store.missingRequired().map((field) => field.name)).toEqual(['name']);
    expect(store.canPreview()).toBe(false);

    store.setMapping('Ragione sociale', 'name');
    store.setMapping('Note', 'name');
    expect(store.duplicateMapped()).toEqual(['name']);
    expect(store.canPreview()).toBe(false);

    store.setMapping('Note', null);
    expect(store.canPreview()).toBe(true);
  });

  it('only offers the normalizers that apply to the mapped fields', async () => {
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));

    expect(store.applicableNormalizers().map((n) => n.code)).toEqual(['trim', 'vat_format']);
    store.setMapping('Partita IVA', null);
    expect(store.applicableNormalizers().map((n) => n.code)).toEqual(['trim']);
  });

  it('runs the preview with the chosen options and moves to step 3', async () => {
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    store.setDedupeKey('vat');
    store.setStrategy('update_existing');
    store.setUpdateMode('overwrite');
    store.toggleNormalizer('trim', false);

    expect(await store.runPreview()).toBe(true);

    expect(api['previewImport']).toHaveBeenCalledWith('op-1', {
      mapping: upload().suggested_mapping,
      dedupe_key: 'vat',
      dedupe_strategy: 'update_existing',
      update_mode: 'overwrite',
      normalizations: ['vat_format'],
      delimiter: ';',
      encoding: 'UTF-8',
      sample_size: 20,
    });
    expect(store.step()).toBe(2);
    expect(store.preview()?.summary.checked).toBe(3);
  });

  it('omits the update mode unless the strategy is update_existing', async () => {
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    store.setDedupeKey('vat');
    store.setStrategy('skip');
    expect(store.options()).not.toHaveProperty('update_mode');
    store.setStrategy('update_existing');
    expect(store.options().update_mode).toBe('merge_non_empty');
  });

  it('drops the preview when a setting changes and goes back to the mapping', async () => {
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    expect(store.preview()).not.toBeNull();

    store.goToStep(1);
    expect(store.step()).toBe(1);
    store.setDelimiter(',');
    expect(store.preview()).toBeNull();
    expect(store.canStart()).toBe(false);
  });

  it('does not allow starting when every checked row is an error', async () => {
    api['previewImport'].mockReturnValue(
      of(preview({ summary: { checked: 3, valid: 0, warnings: 0, errors: 3, duplicates: 0 } })),
    );
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();

    expect(store.canStart()).toBe(false);
  });

  it('runs the full dry-run: polls until the operation leaves validating, then shows the totals', async () => {
    const dryRun = { total_rows: 100, valid: 90, warnings: 4, errors: 5, duplicates: 1 };
    api['previewImport'].mockReturnValue(
      of(preview({ operation: operation({ status: 'validating' }) })),
    );
    api['getOperation']
      .mockReturnValueOnce(of(operation({ status: 'validating' })))
      .mockReturnValueOnce(of(operation({ status: 'pending', dry_run: dryRun })))
      .mockReturnValue(of(operation({ status: 'pending', dry_run: dryRun })));
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));

    await store.runFullDryRun();
    expect(api['previewImport']).toHaveBeenCalledWith(
      'op-1',
      expect.objectContaining({ full_dry_run: true }),
    );
    expect(store.dryRunning()).toBe(true);

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.dryRunning()).toBe(true);
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.dryRunning()).toBe(false);
    expect(store.dryRun()).toEqual(dryRun);

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 5);
    expect(api['getOperation']).toHaveBeenCalledTimes(2);
  });

  it('starts the import, follows it and stops polling when it is completed', async () => {
    api['getOperation']
      .mockReturnValueOnce(
        of(operation({ status: 'processing', progress_percent: 50, processed_rows: 50 })),
      )
      .mockReturnValue(
        of(
          operation({
            status: 'completed',
            progress_percent: 100,
            processed_rows: 100,
            success_rows: 95,
            is_finished: true,
            can_rollback: true,
          }),
        ),
      );
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();

    await store.startImport();
    expect(api['startImport']).toHaveBeenCalledWith(
      'op-1',
      expect.objectContaining({ mapping: upload().suggested_mapping }),
    );
    expect(store.step()).toBe(3);
    expect(store.isRunning()).toBe(true);

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.operation()?.progress_percent).toBe(50);
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(store.operation()?.status).toBe('completed');
    expect(store.operation()?.can_rollback).toBe(true);
    expect(store.isRunning()).toBe(false);

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 5);
    expect(api['getOperation']).toHaveBeenCalledTimes(2);
  });

  it('does not poll an import that the API already finished', async () => {
    api['startImport'].mockReturnValue(of(operation({ status: 'completed', is_finished: true })));
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    await store.startImport();

    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 3);
    expect(api['getOperation']).not.toHaveBeenCalled();
  });

  it('stops polling when the store is destroyed', async () => {
    api['getOperation'].mockReturnValue(of(operation({ status: 'processing' })));
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    await store.startImport();
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
    expect(api['getOperation']).toHaveBeenCalledTimes(1);

    TestBed.resetTestingModule();
    await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 5);
    expect(api['getOperation']).toHaveBeenCalledTimes(1);
  });

  it('rolls the import back only when the operation allows it', async () => {
    actions['rollback'].mockResolvedValue(operation({ status: 'rolled_back', is_finished: true }));
    api['startImport'].mockReturnValue(
      of(operation({ status: 'completed', is_finished: true, can_rollback: false })),
    );
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    await store.startImport();

    await store.rollback();
    expect(actions['rollback']).not.toHaveBeenCalled();
  });

  it('rolls back a completed import and shows the rolled back state', async () => {
    actions['rollback'].mockResolvedValue(operation({ status: 'rolled_back', is_finished: true }));
    api['startImport'].mockReturnValue(
      of(operation({ status: 'completed', is_finished: true, can_rollback: true })),
    );
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    await store.startImport();

    await store.rollback();
    expect(store.operation()?.status).toBe('rolled_back');
    expect(store.feedback()?.key).toBe('BULKUI.feedback.rolledBack');
  });

  it('shows the API message when a rollback is blocked (409)', async () => {
    actions['rollback'].mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { detail: 'Records changed since the import.' },
      }),
    );
    api['startImport'].mockReturnValue(
      of(operation({ status: 'completed', is_finished: true, can_rollback: true })),
    );
    await setup();
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));
    await store.runPreview();
    await store.startImport();

    await store.rollback();
    expect(store.operation()?.status).toBe('completed');
    expect(store.feedback()).toEqual({
      type: 'error',
      key: 'BULKUI.error.rollback',
      text: 'Records changed since the import.',
    });
  });

  it('resets to a new import but keeps the template settings', async () => {
    await setup();
    store.setTemplateFormat('csv');
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'c.csv'));

    store.reset();
    expect(store.step()).toBe(0);
    expect(store.entityKey()).toBeNull();
    expect(store.upload()).toBeNull();
    expect(store.templateFormat()).toBe('csv');
  });

  it('downloads the template of the entity in the language of the user', async () => {
    await setup();
    store.selectEntity('customers');
    store.setTemplateFormat('csv');
    store.setTemplateDelimiter(',');
    store.setTemplateBom(false);

    await store.downloadTemplate();
    expect(actions['downloadTemplate']).toHaveBeenCalledWith('customers', 'csv', ',', false, 'it');
  });
});
