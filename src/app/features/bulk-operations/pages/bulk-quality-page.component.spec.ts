import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '@core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BulkDuplicateGroup } from '../models/bulk-operations.models';
import { BulkQualityStore } from '../store/bulk-quality.store';
import { CATALOG, META, operation } from '../testing/bulk-operations.fixtures';
import { BulkQualityPageComponent } from './bulk-quality-page.component';

const GROUP: BulkDuplicateGroup = {
  key_code: 'vat',
  key_value: 'CHE-123.456.789',
  records: [
    { id: 'c-1', name: 'Acme', city: 'Lugano', updated_at: '2026-01-01T00:00:00Z' },
    { id: 'c-2', name: 'Acme SA', city: 'Lugano', updated_at: '2026-06-01T00:00:00Z' },
  ],
};

describe('BulkQualityPageComponent', () => {
  let fixture: ComponentFixture<BulkQualityPageComponent>;
  let store: InstanceType<typeof BulkQualityStore>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const html = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => html().textContent ?? '';

  async function refresh(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    api = {
      getCatalog: vi.fn(() => of(CATALOG)),
      runAudit: vi.fn(() =>
        of({
          entity: 'customers',
          total_records: 120,
          scanned_records: 118,
          score: 76,
          issues: [
            {
              rule_code: 'vat_invalid',
              severity: 'error',
              affected_count: 7,
              sample_ids: ['c-1', 'c-2', 'c-3'],
            },
            {
              rule_code: 'phone_format',
              severity: 'warning',
              affected_count: 12,
              sample_ids: ['c-9'],
            },
          ],
          duplicate_groups: [{ key_code: 'vat', groups: 1, records: 2 }],
        }),
      ),
      listDuplicateGroups: vi.fn(() => of({ data: [GROUP], meta: META })),
      mergeDuplicates: vi.fn(() =>
        of(operation({ type: 'merge', status: 'completed', is_finished: true })),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [BulkQualityPageComponent],
      providers: [
        provideRouter([]),
        { provide: BulkOperationsApi, useValue: api },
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
    fixture = TestBed.createComponent(BulkQualityPageComponent);
    store = fixture.debugElement.injector.get(BulkQualityStore);
    await refresh();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('shows nothing but the toolbar before an audit and disables the audit button', () => {
    expect(text()).toContain('BULKUI.quality.runAudit');
    expect(text()).not.toContain('BULKUI.quality.issues');
    const buttons = Array.from(html().querySelectorAll('button'));
    const audit = buttons.find((b) => b.textContent?.includes('BULKUI.quality.runAudit'));
    expect(audit?.disabled).toBe(true);
  });

  it('renders the score, the issues per rule label and the duplicate groups after the audit', async () => {
    store.selectEntity('customers');
    await store.runAudit();
    await refresh();

    expect(html().querySelector('nz-progress')).not.toBeNull();
    expect(text()).toContain('BULK.RULE.vat_invalid');
    expect(text()).toContain('BULK.RULE.phone_format');
    expect(text()).toContain('BULKUI.severity.error');
    expect(text()).toContain('BULKUI.severity.warning');
    expect(text()).toContain('c-1, c-2, c-3');
    expect(text()).toContain('BULK.DEDUPE.vat');
    expect(text()).toContain('CHE-123.456.789');
  });

  it('compares the records of a group, highlighting the differing fields, and offers the merge', async () => {
    store.selectEntity('customers');
    await store.runAudit();
    store.openGroup(GROUP);
    await refresh();

    expect(html().querySelector('app-bulk-duplicate-compare')).not.toBeNull();
    // `name` differs between the two records, `city` does not.
    const differing = Array.from(html().querySelectorAll('td.cell-differs')).map((td) =>
      td.textContent?.trim(),
    );
    expect(differing).toContain('Acme');
    expect(differing).toContain('Acme SA');
    expect(differing).not.toContain('Lugano');
    expect(text()).toContain('BULKUI.quality.merge');
    // The most recently updated record is the default survivor.
    expect(text()).toContain('BULKUI.quality.survivorTag');
    expect(store.survivorId()).toBe('c-2');
  });

  it('merges the group with the chosen survivor', async () => {
    store.selectEntity('customers');
    await store.runAudit();
    store.openGroup(GROUP);
    store.setSurvivor('c-1');
    await store.merge();
    await refresh();

    expect(api['mergeDuplicates']).toHaveBeenCalledWith({
      entity: 'customers',
      survivor_id: 'c-1',
      duplicate_ids: ['c-2'],
    });
    expect(text()).toContain('BULKUI.quality.merged');
  });
});
