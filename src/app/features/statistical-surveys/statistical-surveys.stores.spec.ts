import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SvyDrilldown, SvyPageMeta, StatisticalSurveysApiService } from '@core';
import {
  SvyCatalogStore,
  SvyDrilldownStore,
  SvyMappingsStore,
  SvyObligationsStore,
  SvyRunStore,
} from './statistical-surveys.stores';
import {
  catalog,
  dashboard,
  drilldown,
  field,
  mapping,
  obligation,
  pageMeta,
  pageOf,
  run,
} from './statistical-surveys.testing';

const problem = (status: number, detail: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { status, detail } }));

describe('statistical surveys stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getCatalog: vi.fn(() => of(catalog())),
      getDashboard: vi.fn(() => of(dashboard())),
      listObligations: vi.fn(() => of(pageOf([obligation('o-1'), obligation('o-2')]))),
      createObligation: vi.fn(() => of(obligation('o-3'))),
      updateObligation: vi.fn((id: string) => of(obligation(id, { notes: 'edited' }))),
      deleteObligation: vi.fn(() => of(null)),
      seedCalendar: vi.fn(() => of({ created: [obligation('o-9')], skipped: 2 })),
      compile: vi.fn(() => of(run('r-new'))),
      getRun: vi.fn(() => of(run('r-1'))),
      overrideField: vi.fn(() =>
        of(
          run('r-1', {
            plausibility_status: 'PASSED',
            plausibility_results: [],
            sections: [
              {
                section_code: 'personnel',
                label_key: 'STATSURVEY.SECTION.personnel',
                fields: [
                  field('f-wages', 'WAGES', {
                    manual_override_value: 90,
                    effective_value: 90,
                    is_overridden: true,
                    override_reason: 'Audited',
                  }),
                ],
              },
            ],
          }),
        ),
      ),
      submitReceipt: vi.fn(() => of(run('r-1', { protocol_receipt_number: 'P-1' }))),
      exportRun: vi.fn(() => of({ blob: new Blob(['x']), filename: 'besta.xml' })),
      getDrilldown: vi.fn(() => of({ drilldown: drilldown(), meta: pageMeta })),
      listMappings: vi.fn(() => of(pageOf([mapping('m-1')]))),
      createMapping: vi.fn(() => of(mapping('m-2'))),
      updateMapping: vi.fn((id: string) => of(mapping(id, { rounding_rule: 'NEAREST_INTEGER' }))),
      deleteMapping: vi.fn(() => of(null)),
    };
    TestBed.configureTestingModule({
      providers: [
        SvyObligationsStore,
        SvyRunStore,
        SvyDrilldownStore,
        SvyMappingsStore,
        { provide: StatisticalSurveysApiService, useValue: api },
      ],
    });
  });

  describe('catalog', () => {
    it('loads the catalog once unless forced', async () => {
      const store = TestBed.inject(SvyCatalogStore);

      await store.load();
      await store.load();
      expect(api['getCatalog']).toHaveBeenCalledTimes(1);
      expect(store.surveys()).toHaveLength(3);

      await store.load(true);
      expect(api['getCatalog']).toHaveBeenCalledTimes(2);
    });

    it('stays empty when the catalog cannot be read', async () => {
      api['getCatalog'].mockReturnValue(problem(500, 'down'));
      const store = TestBed.inject(SvyCatalogStore);

      await store.load();

      expect(store.catalog()).toBeNull();
      expect(store.loaded()).toBe(false);
    });
  });

  describe('obligations', () => {
    it('loads the list and the KPI cards for the year of the filter', async () => {
      const store = TestBed.inject(SvyObligationsStore);

      await store.load({ reference_year: 2026, authority: 'UST_BFS_CH' });

      expect(api['listObligations']).toHaveBeenCalledWith(
        expect.objectContaining({ reference_year: 2026, authority: 'UST_BFS_CH', page: 1 }),
      );
      expect(api['getDashboard']).toHaveBeenCalledWith(2026);
      expect(store.items()).toHaveLength(2);
      expect(store.dashboard()?.active).toBe(6);
      expect(store.meta()?.total).toBe(2);
    });

    it('goes back to the first page on a new filter and keeps the page it is told to open', async () => {
      const store = TestBed.inject(SvyObligationsStore);

      await store.load({ page: 3 });
      expect(store.filters().page).toBe(3);

      await store.load({ status: 'PENDING' });
      expect(store.filters().page).toBe(1);
      expect(store.filters().status).toBe('PENDING');
    });

    it('keeps the list when only the KPI cards fail and reports a failed list', async () => {
      api['getDashboard'].mockReturnValue(problem(500, 'down'));
      const store = TestBed.inject(SvyObligationsStore);
      await store.load();
      expect(store.items()).toHaveLength(2);
      expect(store.dashboard()).toBeNull();

      api['listObligations'].mockReturnValue(problem(403, 'Forbidden'));
      await store.load();
      expect(store.error()?.message).toBe('Forbidden');
    });

    it('creates, updates and deletes an obligation and refreshes the numbers', async () => {
      const store = TestBed.inject(SvyObligationsStore);
      await store.load();
      api['listObligations'].mockClear();

      expect((await store.create({} as never)).ok).toBe(true);
      expect(api['listObligations']).toHaveBeenCalledTimes(1);

      expect((await store.update('o-1', { notes: 'edited' })).ok).toBe(true);
      expect(store.items().find((item) => item.id === 'o-1')?.notes).toBe('edited');

      expect((await store.remove('o-2')).ok).toBe(true);
      expect(api['deleteObligation']).toHaveBeenCalledWith('o-2');
    });

    it('answers a refused write with the message of the API', async () => {
      api['createObligation'].mockReturnValue(problem(422, 'Deadline is before the period'));
      const store = TestBed.inject(SvyObligationsStore);

      const outcome = await store.create({} as never);

      expect(outcome).toEqual({ ok: false, code: null, message: 'Deadline is before the period' });
    });

    it('seeds the calendar and says how many were created and skipped', async () => {
      const store = TestBed.inject(SvyObligationsStore);

      const outcome = await store.seedCalendar({ year: 2027, authorities: ['ISTAT_IT'] });

      expect(api['seedCalendar']).toHaveBeenCalledWith({ year: 2027, authorities: ['ISTAT_IT'] });
      expect(outcome.ok).toBe(true);
      expect(outcome.result?.created).toHaveLength(1);
      expect(outcome.result?.skipped).toBe(2);
    });

    it('compiles the questionnaire and returns the id of the run', async () => {
      const store = TestBed.inject(SvyObligationsStore);

      const outcome = await store.compile('o-1');

      expect(api['compile']).toHaveBeenCalledWith('o-1');
      expect(outcome).toMatchObject({ ok: true, runId: 'r-new' });
    });

    it('gives the refusal of a failed compile and no run', async () => {
      api['compile'].mockReturnValue(problem(422, 'Already submitted'));
      const store = TestBed.inject(SvyObligationsStore);

      expect(await store.compile('o-1')).toMatchObject({
        ok: false,
        runId: null,
        message: 'Already submitted',
      });
    });
  });

  describe('run cockpit', () => {
    it('loads the run and derives the sections, the plausibility groups and the field labels', async () => {
      const store = TestBed.inject(SvyRunStore);

      await store.load('r-1');

      expect(store.sections()).toHaveLength(2);
      expect(store.groups().warnings).toHaveLength(1);
      expect(store.groups().passed).toHaveLength(1);
      expect(store.exportBlocked()).toBe(false);
      expect(store.fieldLabels().get('WAGES')).toBe('STATSURVEY.FIELD.WAGES');
    });

    it('reports a run that cannot be read', async () => {
      api['getRun'].mockReturnValue(problem(404, 'Not found'));
      const store = TestBed.inject(SvyRunStore);

      await store.load('r-x');

      expect(store.run()).toBeNull();
      expect(store.error()?.message).toBe('Not found');
    });

    it('blocks the export when the plausibility failed', async () => {
      api['getRun'].mockReturnValue(of(run('r-1', { plausibility_status: 'FAILED' })));
      const store = TestBed.inject(SvyRunStore);

      await store.load('r-1');

      expect(store.exportBlocked()).toBe(true);
    });

    it('sets an override with its trimmed reason and takes the re-run plausibility', async () => {
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');

      const outcome = await store.saveOverride('f-wages', 90, '  Audited figure  ');

      expect(api['overrideField']).toHaveBeenCalledWith('r-1', 'f-wages', {
        manual_override_value: 90,
        override_reason: 'Audited figure',
      });
      expect(outcome.ok).toBe(true);
      expect(store.run()?.plausibility_status).toBe('PASSED');
      expect(store.field('f-wages')?.is_overridden).toBe(true);
      expect(store.saving()).toBe(false);
    });

    it('keeps the sections shown when the answer carries none', async () => {
      api['overrideField'].mockReturnValue(of(run('r-1', { sections: undefined })));
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');

      await store.clearOverride('f-wages');

      expect(api['overrideField']).toHaveBeenCalledWith('r-1', 'f-wages', {
        manual_override_value: null,
        override_reason: null,
      });
      expect(store.sections()).toHaveLength(2);
    });

    it('gives the refusal of an override', async () => {
      api['overrideField'].mockReturnValue(problem(422, 'The run is already submitted'));
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');

      expect(await store.saveOverride('f-wages', 1, 'x')).toMatchObject({
        ok: false,
        message: 'The run is already submitted',
      });
      expect(store.saving()).toBe(false);
    });

    it('registers the protocol receipt', async () => {
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');

      const outcome = await store.submitReceipt({ protocol_receipt_number: 'P-1' });

      expect(api['submitReceipt']).toHaveBeenCalledWith('r-1', { protocol_receipt_number: 'P-1' });
      expect(outcome.ok).toBe(true);
      expect(store.run()?.protocol_receipt_number).toBe('P-1');
    });

    it('does nothing without a loaded run', async () => {
      const store = TestBed.inject(SvyRunStore);

      expect((await store.saveOverride('f', 1, 'x')).ok).toBe(false);
      expect((await store.clearOverride('f')).ok).toBe(false);
      expect((await store.submitReceipt({ protocol_receipt_number: 'P' })).ok).toBe(false);
      expect((await store.download()).ok).toBe(false);
      expect(api['overrideField']).not.toHaveBeenCalled();
    });

    it('downloads the export and gives the refusal of a blocked one', async () => {
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');

      expect((await store.download()).ok).toBe(true);
      expect(api['exportRun']).toHaveBeenCalledWith('r-1');
      expect(click).toHaveBeenCalled();

      api['exportRun'].mockReturnValue(problem(422, 'Plausibility failed'));
      expect(await store.download()).toMatchObject({ ok: false, message: 'Plausibility failed' });
      click.mockRestore();
    });
  });

  describe('drill-down', () => {
    it('opens a field and pages through the records', async () => {
      const store = TestBed.inject(SvyDrilldownStore);

      await store.open('r-1', 'f-revenue');
      expect(api['getDrilldown']).toHaveBeenLastCalledWith('r-1', 'f-revenue', 1, 25);
      expect(store.data()?.rows).toHaveLength(2);

      await store.goTo(2);
      expect(api['getDrilldown']).toHaveBeenLastCalledWith('r-1', 'f-revenue', 2, 25);

      await store.reload();
      expect(api['getDrilldown']).toHaveBeenCalledTimes(3);
    });

    it('does not read anything before a field was opened', async () => {
      const store = TestBed.inject(SvyDrilldownStore);

      await store.goTo(2);
      await store.reload();

      expect(api['getDrilldown']).not.toHaveBeenCalled();
    });

    it('ignores the slow answer of a field the user already left', async () => {
      const slowAnswer = new Subject<{ drilldown: SvyDrilldown; meta: SvyPageMeta }>();
      api['getDrilldown']
        .mockReturnValueOnce(slowAnswer)
        .mockReturnValueOnce(of({ drilldown: drilldown({ id: 'fast' }), meta: pageMeta }));
      const store = TestBed.inject(SvyDrilldownStore);

      const slow = store.open('r-1', 'f-a');
      await store.open('r-1', 'f-b');
      slowAnswer.next({ drilldown: drilldown({ id: 'slow' }), meta: pageMeta });
      await slow;

      expect(store.data()?.field.id).toBe('fast');
    });

    it('shows the refusal and clears the state', async () => {
      api['getDrilldown'].mockReturnValue(problem(404, 'No lineage'));
      const store = TestBed.inject(SvyDrilldownStore);

      await store.open('r-1', 'f-x');
      expect(store.error()?.message).toBe('No lineage');
      expect(store.data()).toBeNull();

      store.clear();
      expect(store.error()).toBeNull();
      expect(store.fieldId()).toBeNull();
    });
  });

  describe('mapping rules', () => {
    it('loads with filters and goes back to the first page', async () => {
      const store = TestBed.inject(SvyMappingsStore);

      await store.load({ authority: 'ISTAT_IT', survey_code: 'ISTAT_SCI_PMI' });

      expect(api['listMappings']).toHaveBeenCalledWith(
        expect.objectContaining({ authority: 'ISTAT_IT', survey_code: 'ISTAT_SCI_PMI', page: 1 }),
      );
      expect(store.items()).toHaveLength(1);
    });

    it('creates, updates in place and deletes a rule', async () => {
      const store = TestBed.inject(SvyMappingsStore);
      await store.load();

      expect((await store.create({} as never)).ok).toBe(true);
      expect((await store.update('m-1', {} as never)).ok).toBe(true);
      expect(store.items()[0].rounding_rule).toBe('NEAREST_INTEGER');
      expect((await store.remove('m-1')).ok).toBe(true);
      expect(api['deleteMapping']).toHaveBeenCalledWith('m-1');
    });

    it('gives the refusal of a system default rule', async () => {
      api['deleteMapping'].mockReturnValue(problem(403, 'System rules cannot be deleted'));
      const store = TestBed.inject(SvyMappingsStore);

      expect(await store.remove('m-sys')).toMatchObject({
        ok: false,
        message: 'System rules cannot be deleted',
      });
    });
  });
});
