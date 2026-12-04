import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BulkOperation } from '../models/bulk-operations.models';
import { CATALOG, META, operation } from '../testing/bulk-operations.fixtures';
import { BulkHistoryPageComponent } from './bulk-history-page.component';

describe('BulkHistoryPageComponent', () => {
  let fixture: ComponentFixture<BulkHistoryPageComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let actions: Record<string, ReturnType<typeof vi.fn>>;

  async function render(items: BulkOperation[]): Promise<void> {
    api['listOperations'].mockReturnValue(
      of({ data: items, meta: { ...META, total: items.length } }),
    );
    fixture = TestBed.createComponent(BulkHistoryPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const rows = (): HTMLElement[] =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tbody tr'),
    ).filter(
      (row) => row.querySelector('td') !== null && !row.classList.contains('ant-table-placeholder'),
    );

  beforeEach(async () => {
    api = {
      getCatalog: vi.fn(() => of(CATALOG)),
      listOperations: vi.fn(),
    };
    actions = {
      downloadErrorReport: vi.fn(() => Promise.resolve()),
      downloadOutput: vi.fn(),
      rollback: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [BulkHistoryPageComponent],
      providers: [
        provideRouter([]),
        { provide: BulkOperationsApi, useValue: api },
        { provide: BulkOperationActions, useValue: actions },
        {
          provide: I18nService,
          useValue: {
            dictionaryLocale: () => 'it-CH',
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('renders one table row per operation with type, entity, status and user', async () => {
    await render([
      operation({ id: 'a', status: 'completed', is_finished: true }),
      operation({
        id: 'b',
        type: 'export',
        entity_type: 'suppliers',
        status: 'failed',
        is_finished: true,
      }),
    ]);

    expect(rows()).toHaveLength(2);
    const first = rows()[0].textContent ?? '';
    expect(first).toContain('BULK.TYPE.import');
    expect(first).toContain('BULK.ENTITY.customers');
    expect(first).toContain('BULK.STATUS.completed');
    expect(first).toContain('Anna Rossi');
    expect(rows()[1].textContent).toContain('BULK.TYPE.export');
    expect(rows()[1].textContent).toContain('BULK.STATUS.failed');
  });

  it('shows the rollback button only for operations that can be rolled back', async () => {
    await render([
      operation({ id: 'a', status: 'completed', is_finished: true, can_rollback: true }),
      operation({ id: 'b', status: 'completed', is_finished: true, can_rollback: false }),
      operation({ id: 'c', status: 'rolled_back', is_finished: true, can_rollback: false }),
    ]);

    const hasRollback = rows().map((row) =>
      (row.textContent ?? '').includes('BULKUI.history.rollback'),
    );
    expect(hasRollback).toEqual([true, false, false]);
  });

  it('offers the error report only when the operation has one, and the file only for exports', async () => {
    await render([
      operation({ id: 'a', status: 'completed', is_finished: true, has_error_report: true }),
      operation({
        id: 'b',
        type: 'export',
        status: 'completed',
        is_finished: true,
        has_output_file: true,
      }),
    ]);

    expect(rows()[0].textContent).toContain('BULKUI.history.errorReport');
    expect(rows()[0].textContent).not.toContain('BULKUI.history.downloadFile');
    expect(rows()[1].textContent).not.toContain('BULKUI.history.errorReport');
    expect(rows()[1].textContent).toContain('BULKUI.history.downloadFile');
  });

  it('shows a progress bar for operations that are still running', async () => {
    await render([operation({ id: 'a', status: 'processing', progress_percent: 45 })]);

    expect(rows()[0].querySelector('nz-progress')).not.toBeNull();
  });

  it('links to the import wizard, bulk update and data quality pages', async () => {
    await render([]);
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(
      (a) => a.getAttribute('href'),
    );

    expect(links).toContain('/bulk-operations/import');
    expect(links).toContain('/bulk-operations/bulk-update');
    expect(links).toContain('/bulk-operations/data-quality');
  });
});
