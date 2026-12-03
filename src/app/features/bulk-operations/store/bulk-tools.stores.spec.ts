import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BULK_POLL_INTERVAL_MS } from '../data-access/operation-poller';
import { BulkDuplicateGroup, BulkQualityRule } from '../models/bulk-operations.models';
import { CATALOG, META, operation } from '../testing/bulk-operations.fixtures';
import { BulkCatalogStore } from './bulk-catalog.store';
import { BulkExportStore } from './bulk-export.store';
import { BulkQualityStore, defaultSurvivorId } from './bulk-quality.store';
import { BulkUpdateStore } from './bulk-update.store';

describe('bulk operations tool stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let actions: Record<string, ReturnType<typeof vi.fn>>;

  async function configure(store: unknown): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        store as never,
        { provide: BulkOperationsApi, useValue: api },
        { provide: BulkOperationActions, useValue: actions },
      ],
    });
    await TestBed.inject(BulkCatalogStore).load();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    api = { getCatalog: vi.fn(() => of(CATALOG)), getOperation: vi.fn() };
    actions = { downloadOutput: vi.fn(() => Promise.resolve()), rollback: vi.fn() };
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  describe('BulkCatalogStore', () => {
    it('splits the entities by capability and loads only once', async () => {
      await configure(BulkExportStore);
      const catalog = TestBed.inject(BulkCatalogStore);

      expect(catalog.importable().map((e) => e.key)).toEqual(['customers']);
      expect(catalog.exportable().map((e) => e.key)).toEqual(['customers', 'invoices']);
      expect(catalog.bulkUpdatable().map((e) => e.key)).toEqual(['customers']);
      expect(catalog.entity('invoices')?.key).toBe('invoices');
      expect(catalog.entity(null)).toBeNull();

      await catalog.load();
      expect(api['getCatalog']).toHaveBeenCalledTimes(1);
    });
  });

  describe('BulkExportStore', () => {
    it('selects every column by default and sends the export request', async () => {
      api['startExport'] = vi.fn(() => of(operation({ type: 'export', status: 'processing' })));
      api['getOperation'].mockReturnValue(
        of(
          operation({
            type: 'export',
            status: 'completed',
            is_finished: true,
            has_output_file: true,
            progress_percent: 100,
          }),
        ),
      );
      await configure(BulkExportStore);
      const store = TestBed.inject(BulkExportStore);

      store.selectEntity('customers');
      expect(store.columns()).toEqual(['name', 'vat_number', 'credit_limit', 'is_active']);
      expect(store.filterableFields().map((f) => f.name)).toEqual([
        'name',
        'vat_number',
        'is_active',
      ]);

      store.setFormat('csv');
      store.setDelimiter(';');
      store.setBom(true);
      store.toggleColumn('credit_limit', false);
      store.setFilterRows([{ id: 1, field: 'is_active', value: 'true' }]);
      store.setSearch(' acme ');
      expect(store.canSubmit()).toBe(true);

      await store.submit();
      expect(api['startExport']).toHaveBeenCalledWith({
        entity: 'customers',
        format: 'csv',
        delimiter: ';',
        bom: true,
        columns: ['name', 'vat_number', 'is_active'],
        filters: { is_active: true },
        search: 'acme',
      });
      expect(store.isRunning()).toBe(true);
      expect(store.canDownload()).toBe(false);

      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
      expect(store.canDownload()).toBe(true);
      expect(store.isRunning()).toBe(false);

      await store.download();
      expect(actions['downloadOutput']).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'op-1' }),
      );
      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 3);
      expect(api['getOperation']).toHaveBeenCalledTimes(1);
    });

    it('sends neither delimiter nor BOM for XLSX and needs at least one column', async () => {
      await configure(BulkExportStore);
      const store = TestBed.inject(BulkExportStore);
      store.selectEntity('invoices');
      store.setFormat('xlsx');

      expect(store.request()).toEqual({ entity: 'invoices', format: 'xlsx', columns: ['number'] });
      store.setColumns([]);
      expect(store.canSubmit()).toBe(false);
    });

    it('stops polling when the store is destroyed', async () => {
      api['startExport'] = vi.fn(() => of(operation({ type: 'export', status: 'processing' })));
      api['getOperation'].mockReturnValue(of(operation({ type: 'export', status: 'processing' })));
      await configure(BulkExportStore);
      const store = TestBed.inject(BulkExportStore);
      store.selectEntity('customers');
      await store.submit();
      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
      expect(api['getOperation']).toHaveBeenCalledTimes(1);

      TestBed.resetTestingModule();
      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 3);
      expect(api['getOperation']).toHaveBeenCalledTimes(1);
    });
  });

  describe('BulkUpdateStore', () => {
    it('prefills a selection of ids for an entity list', async () => {
      await configure(BulkUpdateStore);
      const store = TestBed.inject(BulkUpdateStore);

      store.selectIds('customers', ['c-1', 'c-2']);
      expect(store.entityKey()).toBe('customers');
      expect(store.selectionMode()).toBe('ids');
      expect(store.ids()).toEqual(['c-1', 'c-2']);
      expect(store.hasSelection()).toBe(true);
    });

    it('only allows the updatable fields and the change modes that fit their type', async () => {
      await configure(BulkUpdateStore);
      const store = TestBed.inject(BulkUpdateStore);
      store.selectEntity('customers');

      expect(store.updatableFields().map((f) => f.name)).toEqual([
        'vat_number',
        'credit_limit',
        'is_active',
      ]);

      store.addChange();
      const id = store.changeRows()[0].id;
      store.updateChange(id, { field: 'credit_limit' });
      expect(store.changeRows()[0].mode).toBe('set');
      store.updateChange(id, { mode: 'increase_percent', value: '10' });
      expect(store.changes()).toEqual([
        { field: 'credit_limit', mode: 'increase_percent', value: 10 },
      ]);

      // A text field does not support percent changes: the mode falls back to a valid one.
      store.updateChange(id, { field: 'vat_number' });
      expect(store.changeRows()[0].mode).toBe('set');
      expect(store.changeRows()[0].value).toBe('');

      store.updateChange(id, { mode: 'clear' });
      expect(store.changes()).toEqual([{ field: 'vat_number', mode: 'clear', value: null }]);
      expect(store.changesComplete()).toBe(true);
    });

    it('refuses an empty selection by filters', async () => {
      await configure(BulkUpdateStore);
      const store = TestBed.inject(BulkUpdateStore);
      store.selectEntity('customers');
      expect(store.hasSelection()).toBe(false);
      store.setFilterRows([{ id: 1, field: 'is_active', value: 'false' }]);
      expect(store.hasSelection()).toBe(true);
    });

    it('previews the affected records, then executes only after a preview, and follows the operation', async () => {
      api['previewBulkUpdate'] = vi.fn(() => of({ affected_count: 2, sample: [] }));
      api['startBulkUpdate'] = vi.fn(() =>
        of(operation({ type: 'bulk_update', status: 'processing' })),
      );
      api['getOperation'].mockReturnValue(
        of(
          operation({
            type: 'bulk_update',
            status: 'completed',
            is_finished: true,
            can_rollback: true,
          }),
        ),
      );
      await configure(BulkUpdateStore);
      const store = TestBed.inject(BulkUpdateStore);
      store.selectIds('customers', ['c-1', 'c-2']);
      store.addChange();
      store.updateChange(store.changeRows()[0].id, {
        field: 'credit_limit',
        mode: 'increase_amount',
        value: '50',
      });

      // Nothing is applied before the preview.
      await store.execute();
      expect(api['startBulkUpdate']).not.toHaveBeenCalled();

      await store.previewAffected();
      expect(api['previewBulkUpdate']).toHaveBeenCalledWith({
        entity: 'customers',
        ids: ['c-1', 'c-2'],
        changes: [{ field: 'credit_limit', mode: 'increase_amount', value: 50 }],
      });
      expect(store.preview()?.affected_count).toBe(2);

      await store.execute();
      expect(api['startBulkUpdate']).toHaveBeenCalledTimes(1);
      expect(store.isRunning()).toBe(true);

      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS);
      expect(store.operation()?.can_rollback).toBe(true);
      expect(store.isRunning()).toBe(false);

      actions['rollback'].mockResolvedValue(
        operation({ type: 'bulk_update', status: 'rolled_back', is_finished: true }),
      );
      await store.rollback();
      expect(store.operation()?.status).toBe('rolled_back');

      await vi.advanceTimersByTimeAsync(BULK_POLL_INTERVAL_MS * 3);
      expect(api['getOperation']).toHaveBeenCalledTimes(1);
    });

    it('sends filters and search for a selection by filters and drops the preview when the changes change', async () => {
      api['previewBulkUpdate'] = vi.fn(() => of({ affected_count: 5, sample: [] }));
      await configure(BulkUpdateStore);
      const store = TestBed.inject(BulkUpdateStore);
      store.selectEntity('customers');
      store.setFilterRows([{ id: 1, field: 'is_active', value: 'true' }]);
      store.setSearch('ac');
      store.addChange();
      store.updateChange(store.changeRows()[0].id, {
        field: 'is_active',
        mode: 'set',
        value: 'false',
      });

      await store.previewAffected();
      expect(api['previewBulkUpdate']).toHaveBeenCalledWith({
        entity: 'customers',
        filters: { is_active: true },
        search: 'ac',
        changes: [{ field: 'is_active', mode: 'set', value: false }],
      });
      expect(store.preview()).not.toBeNull();

      store.updateChange(store.changeRows()[0].id, { value: 'true' });
      expect(store.preview()).toBeNull();
    });
  });

  describe('BulkQualityStore', () => {
    const group = (): BulkDuplicateGroup => ({
      key_code: 'vat',
      key_value: 'CHE1',
      records: [
        { id: 'c-1', name: 'Acme', city: 'Lugano', updated_at: '2026-01-01T00:00:00Z' },
        { id: 'c-2', name: 'Acme SA', city: 'Lugano', updated_at: '2026-06-01T00:00:00Z' },
        { id: 'c-3', name: 'Acme', city: 'Bern', updated_at: '2026-03-01T00:00:00Z' },
      ],
    });

    it('picks the most recently updated record as default survivor', () => {
      expect(defaultSurvivorId(group())).toBe('c-2');
      expect(defaultSurvivorId({ key_code: 'vat', key_value: 'x', records: [] })).toBeNull();
    });

    it('runs the audit and loads the first group list that has duplicates', async () => {
      api['runAudit'] = vi.fn(() =>
        of({
          entity: 'customers',
          total_records: 100,
          scanned_records: 100,
          score: 82,
          issues: [
            { rule_code: 'vat_valid', severity: 'warning', affected_count: 3, sample_ids: ['c-1'] },
          ],
          duplicate_groups: [
            { key_code: 'email', groups: 0, records: 0 },
            { key_code: 'vat', groups: 1, records: 3 },
          ],
        }),
      );
      api['listDuplicateGroups'] = vi.fn(() => of({ data: [group()], meta: META }));
      await configure(BulkQualityStore);
      const store = TestBed.inject(BulkQualityStore);

      store.selectEntity('customers');
      await store.runAudit();

      expect(store.audit()?.score).toBe(82);
      expect(api['runAudit']).toHaveBeenCalledWith('customers');
      expect(api['listDuplicateGroups']).toHaveBeenCalledWith('customers', 'vat', 1);
      expect(store.duplicateKey()).toBe('vat');
      expect(store.groups()).toHaveLength(1);
    });

    it('compares a group, tracks per-field choices and merges with the survivor and field choices', async () => {
      api['listDuplicateGroups'] = vi.fn(() => of({ data: [group()], meta: META }));
      api['mergeDuplicates'] = vi.fn(() =>
        of(operation({ type: 'merge', status: 'completed', is_finished: true })),
      );
      await configure(BulkQualityStore);
      const store = TestBed.inject(BulkQualityStore);
      store.selectEntity('customers');
      await store.loadGroups('vat');
      store.openGroup(group());

      expect(store.survivorId()).toBe('c-2');
      expect(store.differing()).toEqual(['id', 'name', 'city', 'updated_at']);
      expect(store.canMerge()).toBe(true);

      store.chooseField('city', 'c-3');
      store.chooseField('name', 'c-2'); // the survivor itself: no explicit choice needed
      expect(store.fieldChoices()).toEqual({ city: 'c-3' });
      expect(store.mergeRequest()).toEqual({
        entity: 'customers',
        survivor_id: 'c-2',
        duplicate_ids: ['c-1', 'c-3'],
        field_choices: { city: 'c-3' },
      });

      // Choosing another survivor clears the per-field choices.
      store.setSurvivor('c-1');
      expect(store.fieldChoices()).toEqual({});
      expect(store.mergeRequest()?.field_choices).toBeUndefined();

      await store.merge();
      expect(api['mergeDuplicates']).toHaveBeenCalledWith({
        entity: 'customers',
        survivor_id: 'c-1',
        duplicate_ids: ['c-2', 'c-3'],
      });
      expect(store.mergeOperation()?.status).toBe('completed');
      expect(store.feedback()?.key).toBe('BULKUI.quality.merged');
      // The group list is reloaded after a merge.
      expect(api['listDuplicateGroups']).toHaveBeenCalledTimes(2);
      expect(store.selectedGroup()).toBeNull();
    });

    it('cannot merge a group of one record', async () => {
      await configure(BulkQualityStore);
      const store = TestBed.inject(BulkQualityStore);
      store.selectEntity('customers');
      store.openGroup({ key_code: 'vat', key_value: 'x', records: [{ id: 'c-1' }] });
      expect(store.canMerge()).toBe(false);
    });

    it('loads, toggles and saves the rules of an entity', async () => {
      const rules: BulkQualityRule[] = [
        {
          entity_type: 'customers',
          rule_type: 'integrity',
          rule_code: 'vat_valid',
          is_enabled: true,
          severity: 'warning',
          config: null,
        },
        {
          entity_type: 'customers',
          rule_type: 'deduplication',
          rule_code: 'vat_unique',
          is_enabled: true,
          severity: 'error',
          config: { threshold: 1 },
        },
      ];
      api['getRules'] = vi.fn(() => of({ rules }));
      api['saveRules'] = vi.fn(() =>
        of({ rules: rules.map((r) => ({ ...r, is_enabled: false })) }),
      );
      await configure(BulkQualityStore);
      const store = TestBed.inject(BulkQualityStore);
      store.selectEntity('customers');

      await store.loadRules();
      expect(store.rules()).toHaveLength(2);

      store.toggleRule('vat_valid', false);
      expect(await store.saveRules()).toBe(true);
      expect(api['saveRules']).toHaveBeenCalledWith({
        entity_type: 'customers',
        rules: [
          { rule_type: 'integrity', rule_code: 'vat_valid', is_enabled: false },
          {
            rule_type: 'deduplication',
            rule_code: 'vat_unique',
            is_enabled: true,
            config: { threshold: 1 },
          },
        ],
      });
      expect(store.feedback()?.key).toBe('BULKUI.quality.rulesSaved');
    });
  });
});
