import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CuttingApiService } from '@core';
import {
  CuttingJobsStore,
  CuttingLookupStore,
  CuttingRemnantsStore,
  CuttingStockStore,
  CuttingWorkspaceStore,
  exportFileName,
} from './cutting.stores';
import {
  barPattern,
  dictionary,
  draftJob,
  job,
  label,
  pageMeta,
  profile,
  remnantLot,
  wrap,
} from './cutting.testing';

const problem = (code: string, message: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, message } }));

describe('cutting stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      listProfiles: vi.fn(() =>
        of(wrap([profile('1'), profile('2', { material: 'Steel' })], pageMeta)),
      ),
      listJobs: vi.fn(() => of(wrap([job('j-1'), draftJob('j-2')], pageMeta))),
      getJob: vi.fn(() => of(wrap(job('j-1')))),
      saveJob: vi.fn(() => of(wrap(draftJob('j-9')))),
      cancelJob: vi.fn(() => of(wrap(job('j-1', { status: 'Cancelled' })))),
      deleteJob: vi.fn(() => of(wrap(null))),
      addItems: vi.fn(() => of(wrap([]))),
      importSources: vi.fn(() => of(wrap([]))),
      updateItem: vi.fn(() => of(wrap(null))),
      deleteItem: vi.fn(() => of(wrap(null))),
      solve: vi.fn(() => of(wrap(job('j-1')))),
      confirmStep: vi.fn(() =>
        of(
          wrap({
            step_number: 1,
            labels: [label()],
            remaining_pieces: 1,
            execution_status: 'InProgress',
          }),
        ),
      ),
      confirmPattern: vi.fn(() =>
        of(
          wrap({
            pattern: barPattern(),
            created_remnants: [remnantLot('n-1')],
            piece_labels: [label()],
            remnant_labels: [],
          }),
        ),
      ),
      exportJob: vi.fn(() => of(new Blob(['x']))),
      listRemnants: vi.fn(() =>
        of(wrap([remnantLot('r-1'), remnantLot('r-2', { status: 'Reserved' })], pageMeta)),
      ),
      saveRemnant: vi.fn(() => of(wrap(remnantLot('r-3')))),
      saveDefectZones: vi.fn(() =>
        of(wrap(remnantLot('r-1', { defect_zones: [{ x: 1, y: 1, width: 5, height: 5 }] }))),
      ),
      deleteRemnant: vi.fn(() => of(wrap(null))),
      saveProfile: vi.fn(() => of(wrap(profile('3')))),
      deleteProfile: vi.fn(() => of(wrap(null))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CuttingApiService, useValue: api },
        CuttingJobsStore,
        CuttingRemnantsStore,
        CuttingStockStore,
        CuttingWorkspaceStore,
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary and the profiles once', async () => {
      const store = TestBed.inject(CuttingLookupStore);

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.catalogs()?.optimization_types).toContain('2D_Guillotine');
      expect(store.materials()).toEqual(['Aluminium', 'Steel']);

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays empty when the API is down', async () => {
      api['getDictionary'].mockReturnValue(problem('x', 'down', 500));
      const store = TestBed.inject(CuttingLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.dictionary()).toBeNull();
    });
  });

  describe('jobs', () => {
    it('lists the jobs and reports a failure', async () => {
      const store = TestBed.inject(CuttingJobsStore);

      await store.load({ status: 'Solved' });
      expect(api['listJobs']).toHaveBeenCalledWith({ per_page: 25, status: 'Solved' });
      expect(store.items()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);

      api['listJobs'].mockReturnValue(problem('boom', 'Broken'));
      await store.load();
      expect(store.error()).toMatchObject({ code: 'boom', message: 'Broken' });
      expect(store.loading()).toBe(false);
    });

    it('creates a job and answers with its id', async () => {
      const store = TestBed.inject(CuttingJobsStore);

      const created = await store.create({ name: 'N', material: 'Alu' });
      expect(created).toMatchObject({ ok: true, id: 'j-9' });
      expect(store.items()[0].id).toBe('j-9');

      api['saveJob'].mockReturnValue(problem('job_code_in_use', 'Used'));
      expect(await store.create({ name: 'N', material: 'Alu' })).toMatchObject({
        ok: false,
        id: null,
        code: 'job_code_in_use',
      });
    });

    it('cancels and removes a job', async () => {
      const store = TestBed.inject(CuttingJobsStore);
      await store.load();

      expect((await store.cancel('j-1')).ok).toBe(true);
      expect(store.items().find((item) => item.id === 'j-1')?.status).toBe('Cancelled');
      expect((await store.remove('j-2')).ok).toBe(true);
      expect(store.items().map((item) => item.id)).toEqual(['j-1']);

      api['deleteJob'].mockReturnValue(problem('job_executed', 'Done'));
      expect((await store.remove('j-1')).code).toBe('job_executed');
    });
  });

  describe('workspace', () => {
    it('opens a job and derives the screen state', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);

      await store.open('j-1');

      expect(store.job()?.job_code).toBe('CUT-20270118-0001');
      expect(store.items()).toHaveLength(2);
      expect(store.patterns()).toHaveLength(2);
      expect(store.kpis()?.virginUsed).toBe(1);
      expect(store.editable()).toBe(true);
      expect(store.executable()).toBe(true);
      expect(store.pieceCount()).toBe(4);
      expect(store.allocatedCount()).toBe(4);
    });

    it('locks editing for an executed job and execution for a simulation', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);

      api['getJob'].mockReturnValue(of(wrap(job('j-1', { status: 'Executed' }))));
      await store.open('j-1');
      expect(store.editable()).toBe(false);
      expect(store.executable()).toBe(false);

      api['getJob'].mockReturnValue(of(wrap(job('j-1', { simulation: true }))));
      await store.open('j-1');
      expect(store.editable()).toBe(true);
      expect(store.executable()).toBe(false);
    });

    it('keeps the refusal when the job cannot be read', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      api['getJob'].mockReturnValue(problem('job_not_found', 'Missing', 404));

      await store.open('nope');

      expect(store.job()).toBeNull();
      expect(store.error()?.code).toBe('job_not_found');
    });

    it('writes the demand and reads the job again', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');
      api['getJob'].mockClear();

      expect((await store.addItems([{ quantity: 1, length_mm: 100 }])).ok).toBe(true);
      expect(
        (
          await store.importSources([
            { type: 'Quote', id: 'q-1', lines: [{ quantity: 1, length_mm: 100 }] },
          ])
        ).ok,
      ).toBe(true);
      expect((await store.updateItem('i-1', { quantity: 5 })).ok).toBe(true);
      expect((await store.removeItem('i-1')).ok).toBe(true);
      expect((await store.saveSettings({ name: 'N', material: 'M', blade_kerf_mm: 4 })).ok).toBe(
        true,
      );

      expect(api['getJob']).toHaveBeenCalledTimes(5);
      expect(api['importSources']).toHaveBeenCalledWith('j-1', [
        { type: 'Quote', id: 'q-1', lines: [{ quantity: 1, length_mm: 100 }] },
      ]);
    });

    it('reports a refused write', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');
      api['addItems'].mockReturnValue(problem('job_not_open', 'Closed'));

      expect(await store.addItems([{ quantity: 1, length_mm: 100 }])).toMatchObject({
        ok: false,
        code: 'job_not_open',
      });
    });

    it('solves a job, with the solving flag on while it runs', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');

      const run = store.solve({ simulate: true });
      expect(store.solving()).toBe(true);
      expect((await run).ok).toBe(true);
      expect(store.solving()).toBe(false);
      expect(api['solve']).toHaveBeenCalledWith('j-1', { simulate: true });

      api['solve'].mockReturnValue(problem('no_stock', 'No stock'));
      expect(await store.solve()).toMatchObject({ ok: false, code: 'no_stock' });
      expect(store.solving()).toBe(false);
    });

    it('confirms a cut and returns its labels, or the refusal', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');

      const done = await store.confirmStep('p-1', 1);
      expect(done.ok).toBe(true);
      expect(done.labels).toHaveLength(1);
      expect(api['confirmStep']).toHaveBeenCalledWith('j-1', 'p-1', 1);

      api['confirmStep'].mockReturnValue(problem('previous_step_pending', 'Earlier cuts first'));
      expect(await store.confirmStep('p-1', 2)).toMatchObject({
        ok: false,
        code: 'previous_step_pending',
        labels: [],
      });
    });

    it('confirms a pattern with the rack location of the new remnants', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');

      const done = await store.confirmPattern('p-1', 'RACK-B2');

      expect(done.ok).toBe(true);
      expect(done.result?.created_remnants).toHaveLength(1);
      expect(api['confirmPattern']).toHaveBeenCalledWith('j-1', 'p-1', { location: 'RACK-B2' });

      api['confirmPattern'].mockReturnValue(problem('pattern_already_executed', 'Done'));
      expect(await store.confirmPattern('p-1', null)).toMatchObject({ ok: false, result: null });
    });

    it('cancels the job and downloads a file named after it', async () => {
      const store = TestBed.inject(CuttingWorkspaceStore);
      await store.open('j-1');
      URL.createObjectURL = vi.fn(() => 'blob:cut');
      URL.revokeObjectURL = vi.fn();
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      expect((await store.download('gcode')).ok).toBe(true);
      expect(api['exportJob']).toHaveBeenCalledWith('j-1', 'gcode');
      expect(click).toHaveBeenCalled();

      expect((await store.cancel()).ok).toBe(true);
      expect(store.job()?.status).toBe('Cancelled');

      store.close();
      expect(store.job()).toBeNull();
    });

    it('names the exported files', () => {
      expect(exportFileName('CUT-1', 'csv')).toBe('CUT-1.csv');
      expect(exportFileName('CUT-1', 'gcode')).toBe('CUT-1.nc');
      expect(exportFileName('CUT-1', 'labels')).toBe('CUT-1-labels.pdf');
    });
  });

  describe('remnants', () => {
    it('lists with the filters and totals the value of the remnants in stock', async () => {
      const store = TestBed.inject(CuttingRemnantsStore);

      await store.load({ status: 'Available', min_length: 800 });

      expect(api['listRemnants']).toHaveBeenCalledWith({
        per_page: 50,
        status: 'Available',
        min_length: 800,
      });
      expect(store.available()).toHaveLength(1);
      expect(store.totalValue()).toBe(50);
    });

    it('saves, maps the defects of and removes a remnant', async () => {
      const store = TestBed.inject(CuttingRemnantsStore);
      await store.load();

      expect((await store.save({ kind: 'LINEAR', material: 'Alu', length_mm: 900 })).ok).toBe(true);
      expect(store.items()[0].id).toBe('r-3');
      expect((await store.saveDefects('r-1', [{ x: 1, y: 1, width: 5, height: 5 }])).ok).toBe(true);
      expect(store.items().find((lot) => lot.id === 'r-1')?.defect_zones).toHaveLength(1);
      expect((await store.remove('r-2')).ok).toBe(true);
      expect(store.items().some((lot) => lot.id === 'r-2')).toBe(false);

      api['saveDefectZones'].mockReturnValue(problem('defect_outside_remnant', 'Outside'));
      expect((await store.saveDefects('r-1', [])).code).toBe('defect_outside_remnant');
    });
  });

  describe('stock', () => {
    it('lists, saves and removes profiles', async () => {
      const store = TestBed.inject(CuttingStockStore);

      await store.load({ kind: 'SHEET' });
      expect(api['listProfiles']).toHaveBeenCalledWith({ per_page: 50, kind: 'SHEET' });
      expect(store.items()).toHaveLength(2);

      expect(
        (
          await store.save({
            code: 'X',
            name: 'X',
            kind: 'LINEAR',
            material: 'Alu',
            length_mm: 6000,
          })
        ).ok,
      ).toBe(true);
      expect(store.items()[0].id).toBe('3');
      expect((await store.remove('1')).ok).toBe(true);
      expect(store.items().some((item) => item.id === '1')).toBe(false);

      api['saveProfile'].mockReturnValue(problem('profile_code_in_use', 'Used'));
      expect(
        (
          await store.save({
            code: 'X',
            name: 'X',
            kind: 'LINEAR',
            material: 'Alu',
            length_mm: 6000,
          })
        ).code,
      ).toBe('profile_code_in_use');
    });
  });
});
