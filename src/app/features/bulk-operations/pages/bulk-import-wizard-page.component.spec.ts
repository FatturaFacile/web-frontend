import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkImportStore } from '../store/bulk-import.store';
import { CATALOG, operation, preview, upload } from '../testing/bulk-operations.fixtures';
import { BulkImportWizardPageComponent } from './bulk-import-wizard-page.component';

describe('BulkImportWizardPageComponent', () => {
  let fixture: ComponentFixture<BulkImportWizardPageComponent>;
  let store: InstanceType<typeof BulkImportStore>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const html = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const has = (selector: string): boolean => html().querySelector(selector) !== null;
  const text = (): string => html().textContent ?? '';

  async function refresh(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function toPreviewStep(): Promise<void> {
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'customers.csv'));
    await store.runPreview();
    await refresh();
  }

  beforeEach(async () => {
    api = {
      getCatalog: vi.fn(() => of(CATALOG)),
      uploadImport: vi.fn(() => of(upload())),
      previewImport: vi.fn(() => of(preview())),
      startImport: vi.fn(() =>
        of(
          operation({
            status: 'completed',
            is_finished: true,
            can_rollback: true,
            has_error_report: true,
            error_rows: 3,
            success_rows: 97,
            processed_rows: 100,
            progress_percent: 100,
          }),
        ),
      ),
      getOperation: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [BulkImportWizardPageComponent],
      providers: [
        provideRouter([]),
        { provide: BulkOperationsApi, useValue: api },
        {
          provide: BulkOperationActions,
          useValue: { downloadErrorReport: vi.fn(), rollback: vi.fn() },
        },
        {
          provide: I18nService,
          useValue: {
            dictionaryLocale: () => 'it-CH',
            currentLanguage: () => 'it',
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(BulkImportWizardPageComponent);
    store = fixture.debugElement.injector.get(BulkImportStore);
    await refresh();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('starts on step 1 with the four step titles and the upload area', () => {
    expect(text()).toContain('BULKUI.wizard.step1');
    expect(text()).toContain('BULKUI.wizard.step4');
    expect(has('app-bulk-import-step-upload')).toBe(true);
    expect(has('app-bulk-import-step-mapping')).toBe(false);
    expect(has('nz-upload')).toBe(true);
  });

  it('only lists importable entities for the import', () => {
    const catalog = TestBed.inject(BulkCatalogStore);
    expect(catalog.importable().map((entity) => entity.key)).toEqual(['customers']);
    expect(catalog.exportable().map((entity) => entity.key)).toContain('invoices');
  });

  it('moves to the mapping step after the upload and shows the suggested mapping', async () => {
    store.selectEntity('customers');
    await store.uploadFile(new File(['x'], 'customers.csv'));
    await refresh();

    expect(store.step()).toBe(1);
    expect(has('app-bulk-import-step-mapping')).toBe(true);
    expect(has('app-bulk-import-step-upload')).toBe(false);
    expect(text()).toContain('Ragione sociale');
    expect(text()).toContain('BULKUI.dedupe.title');
    expect(text()).toContain('BULK.NORM.trim');
    expect(text()).toContain('BULK.NORM.vat_format');
    // No IBAN field is mapped, so that normalizer is not offered.
    expect(text()).not.toContain('BULK.NORM.iban_format');
  });

  it('moves to the preview with the highlighted rows and the counters', async () => {
    await toPreviewStep();

    expect(has('app-bulk-import-step-preview')).toBe(true);
    expect(html().querySelectorAll('tr.row-error')).toHaveLength(1);
    expect(html().querySelectorAll('tr.row-duplicate')).toHaveLength(1);
    expect(html().querySelectorAll('tr.row-warning')).toHaveLength(0);
    expect(text()).toContain('Name is required.');
    expect(text()).toContain('BULKUI.preview.fullDryRun');
    expect(text()).toContain('BULKUI.preview.start');
  });

  it('goes back to the mapping from the preview', async () => {
    await toPreviewStep();
    store.goToStep(1);
    await refresh();

    expect(has('app-bulk-import-step-mapping')).toBe(true);
    expect(has('app-bulk-import-step-preview')).toBe(false);
  });

  it('shows the execution step with the error report and rollback buttons of a finished import', async () => {
    await toPreviewStep();
    await store.startImport();
    await refresh();

    expect(store.step()).toBe(3);
    expect(has('app-bulk-import-step-run')).toBe(true);
    expect(text()).toContain('BULK.STATUS.completed');
    expect(text()).toContain('BULKUI.history.errorReport');
    expect(text()).toContain('BULKUI.history.rollback');
    expect(text()).toContain('BULKUI.run.another');
  });

  it('hides the rollback and error report buttons when the operation offers neither', async () => {
    api['startImport'].mockReturnValue(
      of(
        operation({
          status: 'completed',
          is_finished: true,
          can_rollback: false,
          has_error_report: false,
        }),
      ),
    );
    await toPreviewStep();
    await store.startImport();
    await refresh();

    expect(text()).not.toContain('BULKUI.history.errorReport');
    expect(text()).not.toContain('BULKUI.history.rollback');
  });

  it('starts another import from the last step', async () => {
    await toPreviewStep();
    await store.startImport();
    await refresh();

    store.reset();
    await refresh();
    expect(has('app-bulk-import-step-upload')).toBe(true);
  });
});
