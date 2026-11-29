import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CuttingApiService,
  ManufacturingApiService,
  SalesApiService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { CuttingDefectEditorComponent } from './cutting-defect-editor.component';
import { CuttingDemandPanelComponent } from './cutting-demand-panel.component';
import { CuttingExecutionPanelComponent } from './cutting-execution-panel.component';
import { CuttingJobsComponent } from './cutting-jobs.component';
import { CuttingKpiStripComponent } from './cutting-kpi-strip.component';
import { CuttingParamsPanelComponent } from './cutting-params-panel.component';
import {
  CuttingRemnantsComponent,
  draftOfRemnant,
  remnantPayload,
} from './cutting-remnants.component';
import {
  CuttingStockComponent,
  draftOfProfile,
  isProfileValid,
  profilePayload,
} from './cutting-stock.component';
import { CuttingWorkspaceComponent } from './cutting-workspace.component';
import {
  barPattern,
  dictionary,
  draftJob,
  job,
  label,
  pageMeta,
  parameters,
  profile,
  remnantLot,
  slab,
  translateSpy,
  wrap,
} from './cutting.testing';
import { blankDemand } from './cutting.util';

const problem = (code: string, message: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: message } }));

describe('cutting screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      listProfiles: vi.fn(() =>
        of(
          wrap(
            [profile('1'), profile('2', { kind: 'SHEET', width_mm: 2070, available_quantity: 4 })],
            pageMeta,
          ),
        ),
      ),
      listJobs: vi.fn(() => of(wrap([job('j-1'), draftJob('j-2')], pageMeta))),
      getJob: vi.fn(() => of(wrap(job('j-1')))),
      saveJob: vi.fn(() => of(wrap(draftJob('j-9')))),
      cancelJob: vi.fn(() => of(wrap(job('j-1', { status: 'Cancelled' })))),
      deleteJob: vi.fn(() => of(wrap(null))),
      addItems: vi.fn(() => of(wrap([]))),
      importSources: vi.fn(() => of(wrap([]))),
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
            created_remnants: [],
            piece_labels: [label('pl-9')],
            remnant_labels: [],
          }),
        ),
      ),
      exportJob: vi.fn(() => of(new Blob(['x']))),
      listRemnants: vi.fn(() =>
        of(
          wrap(
            [
              remnantLot('r-1'),
              slab('r-2'),
              remnantLot('r-3', { status: 'Reserved', location: null }),
            ],
            pageMeta,
          ),
        ),
      ),
      saveRemnant: vi.fn(() => of(wrap(remnantLot('r-4')))),
      saveDefectZones: vi.fn(() => of(wrap(slab('r-2')))),
      deleteRemnant: vi.fn(() => of(wrap(null))),
      saveProfile: vi.fn(() => of(wrap(profile('3')))),
      deleteProfile: vi.fn(() => of(wrap(null))),
    };
    const params = convertToParamMap({ id: 'j-1' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CuttingApiService, useValue: api },
        {
          provide: ManufacturingApiService,
          useValue: {
            getProductionOrders: vi.fn(() =>
              of({ data: [{ id: 'po-1', order_number: 'PO-1' }], meta: {} }),
            ),
          },
        },
        {
          provide: SalesApiService,
          useValue: {
            getQuotes: vi.fn(() => of({ data: [{ id: 'q-1', quote_number: 'Q-1' }], meta: {} })),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(params), snapshot: { paramMap: params } },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const root = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;
  const text = (fixture: { nativeElement: unknown }) => root(fixture).textContent ?? '';

  describe('jobs', () => {
    it('lists the jobs with the type, the status and the yield of the solved ones', async () => {
      const fixture = await render(CuttingJobsComponent);
      const rows = root(fixture).querySelectorAll('[data-test="job-row"]');

      expect(api['listJobs']).toHaveBeenCalled();
      expect(rows).toHaveLength(2);
      expect(text(fixture)).toContain('CUTTING.V.1D_Linear');
      expect(rows[0].textContent).toContain('71.4%');
      expect(rows[1].textContent).toContain('—');
      expect(text(fixture)).toContain('CUT-20270118-0001');
    });

    it('filters by search text and status', async () => {
      const fixture = await render(CuttingJobsComponent);
      const component = fixture.componentInstance as unknown as {
        search: { set(value: string): void };
        status: { set(value: string | null): void };
        reload(): Promise<void>;
      };

      component.search.set(' frames ');
      component.status.set('Solved');
      await component.reload();

      expect(api['listJobs']).toHaveBeenLastCalledWith({
        per_page: 25,
        search: 'frames',
        status: 'Solved',
        optimization_type: undefined,
      });
    });

    it('creates a job and opens its workspace', async () => {
      const fixture = await render(CuttingJobsComponent);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const component = fixture.componentInstance as unknown as {
        openNew(): void;
        patch(change: Record<string, unknown>): void;
        create(): Promise<void>;
        open: () => boolean;
      };

      component.openNew();
      component.patch({
        name: 'Frames',
        material: 'Aluminium',
        optimization_type: '2D_Guillotine',
      });
      await component.create();

      expect(api['saveJob']).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Frames',
          material: 'Aluminium',
          optimization_type: '2D_Guillotine',
        }),
      );
      expect(navigate).toHaveBeenCalledWith(['/cutting', 'j-9']);
      expect(component.open()).toBe(false);
    });

    it('keeps the dialog open and shows the refusal of a failed creation', async () => {
      const fixture = await render(CuttingJobsComponent);
      api['saveJob'].mockReturnValue(problem('job_code_in_use', 'Code used'));
      const component = fixture.componentInstance as unknown as {
        openNew(): void;
        patch(change: Record<string, unknown>): void;
        create(): Promise<void>;
        open: () => boolean;
        dialogError: () => { text: string | null } | null;
      };

      component.openNew();
      component.patch({ name: 'Frames', material: 'Alu' });
      await component.create();

      expect(component.open()).toBe(true);
      expect(component.dialogError()?.text).toBe('Code used');
    });

    it('deletes only open jobs', async () => {
      const fixture = await render(CuttingJobsComponent);

      expect(root(fixture).querySelectorAll('[data-test="job-delete"]')).toHaveLength(2);

      api['listJobs'].mockReturnValue(of(wrap([job('j-3', { status: 'Executed' })], pageMeta)));
      const component = fixture.componentInstance as unknown as { reload(): Promise<void> };
      await component.reload();
      fixture.detectChanges();

      expect(root(fixture).querySelectorAll('[data-test="job-delete"]')).toHaveLength(0);
    });
  });

  describe('kpi strip', () => {
    it('shows the before / after cost and the unplaced pieces of a solved job', () => {
      const fixture = TestBed.createComponent(CuttingKpiStripComponent);
      fixture.componentRef.setInput(
        'job',
        job('j-1', { metrics: { ...job().metrics, unplaced_pieces: 2 } }),
      );
      fixture.detectChanges();

      expect(root(fixture).querySelector('[data-test="kpi-yield"]')?.textContent).toContain(
        '71.4%',
      );
      expect(root(fixture).querySelector('[data-test="kpi-reusable"]')?.textContent).toContain(
        '25.5%',
      );
      expect(root(fixture).querySelector('[data-test="kpi-scrap"]')?.textContent).toContain('3.1%');
      expect(root(fixture).querySelector('[data-test="kpi-cost-before"]')?.textContent).toContain(
        '240.00',
      );
      expect(root(fixture).querySelector('[data-test="kpi-unplaced"]')?.textContent).toContain('2');
    });

    it('stays empty for a draft', () => {
      const fixture = TestBed.createComponent(CuttingKpiStripComponent);
      fixture.componentRef.setInput('job', draftJob());
      fixture.detectChanges();

      expect(root(fixture).querySelector('[data-test="kpi-strip"]')).toBeNull();
    });
  });

  describe('parameters panel', () => {
    it('shows the bar parameters for a 1D job and the sheet parameters for a 2D one', () => {
      const bar = TestBed.createComponent(CuttingParamsPanelComponent);
      bar.componentRef.setInput('job', job());
      bar.detectChanges();
      expect(text(bar)).toContain('CUTTING.UI.param.clamp_grip_mm');
      expect(text(bar)).not.toContain('CUTTING.UI.param.part_spacing_mm');

      const sheet = TestBed.createComponent(CuttingParamsPanelComponent);
      sheet.componentRef.setInput('job', job('j-2', { optimization_type: '2D_TrueShapeDxf' }));
      sheet.detectChanges();
      expect(text(sheet)).toContain('CUTTING.UI.param.part_spacing_mm');
      expect(text(sheet)).not.toContain('CUTTING.UI.param.clamp_grip_mm');
    });

    it('emits the edited parameters and hides the save button when disabled', () => {
      const fixture = TestBed.createComponent(CuttingParamsPanelComponent);
      fixture.componentRef.setInput(
        'job',
        job('j-1', { parameters: parameters({ blade_kerf_mm: 4 }) }),
      );
      fixture.detectChanges();
      const saved: unknown[] = [];
      fixture.componentInstance.saved.subscribe((value) => saved.push(value));
      const component = fixture.componentInstance as unknown as {
        patch(key: string, value: unknown): void;
      };

      component.patch('blade_kerf_mm', 2.5);
      component.patch('remnant_priority_enabled', false);
      fixture.detectChanges();
      (root(fixture).querySelector('[data-test="params-save"]') as HTMLButtonElement).click();

      expect(saved).toEqual([
        expect.objectContaining({
          blade_kerf_mm: 2.5,
          remnant_priority_enabled: false,
          head_trim_mm: 5,
        }),
      ]);

      fixture.componentRef.setInput('disabled', true);
      fixture.detectChanges();
      expect(root(fixture).querySelector('[data-test="params-save"]')).toBeNull();
    });
  });

  describe('demand panel', () => {
    function panel(overrides: Partial<ReturnType<typeof job>> = {}) {
      const fixture = TestBed.createComponent(CuttingDemandPanelComponent);
      const current = job('j-1', overrides);
      fixture.componentRef.setInput('job', current);
      fixture.componentRef.setInput('items', current.demand_items);
      fixture.detectChanges();
      return fixture;
    }

    it('lists the demand with the allocated count and flags a short piece', () => {
      const fixture = TestBed.createComponent(CuttingDemandPanelComponent);
      const current = job();
      fixture.componentRef.setInput('job', current);
      fixture.componentRef.setInput('items', [
        current.demand_items?.[0],
        { ...(current.demand_items?.[1] ?? {}), allocated_quantity: 1 },
      ]);
      fixture.detectChanges();

      expect(root(fixture).querySelectorAll('[data-test="demand-row"]')).toHaveLength(2);
      expect(root(fixture).querySelector('[data-test="piece-count"]')?.textContent).toContain(
        '3 / 4',
      );
      expect(root(fixture).querySelectorAll('[data-test="short"]')).toHaveLength(1);
    });

    it('disables the writes of a job that is not open', () => {
      const fixture = panel({ status: 'Executed' });
      fixture.componentRef.setInput('editable', false);
      fixture.detectChanges();

      expect(
        (root(fixture).querySelector('[data-test="add-piece"]') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (root(fixture).querySelector('[data-test="import-open"]') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (root(fixture).querySelector('[data-test="remove-item"]') as HTMLButtonElement).disabled,
      ).toBe(true);
    });

    it('adds a manual piece and removes another', () => {
      const fixture = panel();
      const added: unknown[] = [];
      const removed: string[] = [];
      fixture.componentInstance.added.subscribe((value) => added.push(value));
      fixture.componentInstance.removed.subscribe((value) => removed.push(value));
      const component = fixture.componentInstance as unknown as {
        openAdd(): void;
        patch(change: Record<string, unknown>): void;
        saveManual(): void;
      };

      component.openAdd();
      component.patch({
        label: 'Rail',
        quantity: 4,
        length_mm: 1200,
        left_angle_deg: 45,
        right_angle_deg: 45,
      });
      component.saveManual();

      expect(added).toEqual([
        [
          expect.objectContaining({
            label: 'Rail',
            quantity: 4,
            length_mm: 1200,
            left_angle_deg: 45,
            right_angle_deg: 45,
          }),
        ],
      ]);

      fixture.componentInstance.removed.emit('i-1');
      expect(removed).toEqual(['i-1']);
    });

    it('batches the lines of production orders and a quote and imports them', async () => {
      const fixture = panel();
      const imported: unknown[] = [];
      fixture.componentInstance.imported.subscribe((value) => imported.push(value));
      const component = fixture.componentInstance as unknown as {
        openImport(): Promise<void>;
        pickType(type: 'ProductionOrder' | 'Quote'): Promise<void>;
        sourceId: { set(value: string | null): void };
        patch(change: Record<string, unknown>): void;
        addLine(): void;
        doImport(): void;
        batches: () => { id: string; lines: unknown[] }[];
      };

      await component.openImport();
      component.sourceId.set('po-1');
      component.patch({ quantity: 2, length_mm: 800 });
      component.addLine();
      component.patch({ quantity: 1, length_mm: 500 });
      component.addLine();
      await component.pickType('Quote');
      component.sourceId.set('q-1');
      component.patch({ quantity: 6, length_mm: 300 });
      component.addLine();

      expect(component.batches()).toHaveLength(2);
      expect(component.batches()[0].lines).toHaveLength(2);

      component.doImport();

      expect(imported).toEqual([
        [
          {
            type: 'ProductionOrder',
            id: 'po-1',
            lines: [
              expect.objectContaining({ quantity: 2, length_mm: 800 }),
              expect.objectContaining({ length_mm: 500 }),
            ],
          },
          {
            type: 'Quote',
            id: 'q-1',
            lines: [expect.objectContaining({ quantity: 6, length_mm: 300 })],
          },
        ],
      ]);
    });

    it('reads a true-shape contour for a nesting job', () => {
      const fixture = panel({ optimization_type: '2D_TrueShapeDxf' });
      const component = fixture.componentInstance as unknown as {
        openAdd(): void;
        patch(change: Record<string, unknown>): void;
        saveManual(): void;
        contourPoints: () => number;
      };
      const added: unknown[][] = [];
      fixture.componentInstance.added.subscribe((value) => added.push(value));

      component.openAdd();
      component.patch({ contour_text: '0,0; 300,0; 300,100; 0,100', length_mm: 300 });
      expect(component.contourPoints()).toBe(4);
      component.saveManual();

      expect((added[0][0] as { contour_json: number[][] }).contour_json).toHaveLength(4);
      expect(blankDemand().contour_text).toBe('');
    });
  });

  describe('execution panel', () => {
    function panel(
      options: { executable?: boolean; pattern?: ReturnType<typeof barPattern> | null } = {},
    ) {
      const fixture = TestBed.createComponent(CuttingExecutionPanelComponent);
      fixture.componentRef.setInput(
        'pattern',
        options.pattern === undefined ? barPattern() : options.pattern,
      );
      fixture.componentRef.setInput('executable', options.executable ?? true);
      fixture.detectChanges();
      return fixture;
    }

    it('offers the five exports', () => {
      const fixture = panel();
      const exported: string[] = [];
      fixture.componentInstance.exported.subscribe((value) => exported.push(value));

      for (const format of ['csv', 'xml', 'dxf', 'gcode', 'labels']) {
        (
          root(fixture).querySelector(`[data-test="export-${format}"]`) as HTMLButtonElement
        ).click();
      }

      expect(exported).toEqual(['csv', 'xml', 'dxf', 'gcode', 'labels']);
    });

    it('confirms the next cut in order and shows the progress and the steps', () => {
      const fixture = panel();
      const steps: number[] = [];
      fixture.componentInstance.stepConfirmed.subscribe((value) => steps.push(value));

      (root(fixture).querySelector('[data-test="confirm-step"]') as HTMLButtonElement).click();

      expect(steps).toEqual([1]);
      expect(root(fixture).querySelectorAll('[data-test="steps"] nz-tag')).toHaveLength(2);
      expect(
        root(fixture).querySelector('[data-test="steps"] [data-state="next"]')?.textContent,
      ).toContain('1');
      expect(root(fixture).querySelector('[data-test="exec-status"]')?.textContent).toContain(
        'CUTTING.V.Pending',
      );
    });

    it('moves the next step on after a confirmed cut and lists the new remnants', () => {
      const pattern = barPattern('p-1', {
        execution_status: 'InProgress',
        placements: [
          { ...(barPattern().placements?.[0] ?? ({} as never)), cut_confirmed: true },
          { ...(barPattern().placements?.[1] ?? ({} as never)) },
        ],
      });
      const fixture = panel({ pattern });

      expect(
        root(fixture).querySelector('[data-test="steps"] [data-state="done"]')?.textContent,
      ).toContain('1');
      expect(
        root(fixture).querySelector('[data-test="steps"] [data-state="next"]')?.textContent,
      ).toContain('2');
      expect(root(fixture).querySelector('[data-test="new-remnants"]')?.textContent).toContain(
        'RM-270118-ABC123',
      );
    });

    it('is locked for a simulation or an executed pattern', () => {
      const locked = panel({ executable: false });
      expect(root(locked).querySelector('[data-test="exec-locked"]')).not.toBeNull();
      expect(
        (root(locked).querySelector('[data-test="confirm-step"]') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (root(locked).querySelector('[data-test="confirm-pattern"]') as HTMLButtonElement).disabled,
      ).toBe(true);

      const executed = panel({ pattern: barPattern('p-1', { execution_status: 'Executed' }) });
      expect(
        (root(executed).querySelector('[data-test="confirm-pattern"]') as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });

    it('shows the thermal labels of the released pieces', () => {
      const fixture = panel();
      fixture.componentRef.setInput('labels', [label(), label('pl-2')]);
      fixture.detectChanges();

      const cards = root(fixture).querySelectorAll('[data-test="label-card"]');
      expect(cards).toHaveLength(2);
      expect(cards[0].textContent).toContain('CF-CUT-20270118-0001-P1-1');
      expect(cards[0].textContent).toContain('Rossi');
    });

    it('renders only the exports without a pattern', () => {
      const fixture = panel({ pattern: null });

      expect(root(fixture).querySelector('[data-test="export-csv"]')).not.toBeNull();
      expect(root(fixture).querySelector('[data-test="confirm-step"]')).toBeNull();
    });
  });

  describe('workspace', () => {
    it('opens the job of the route with the KPI strip, the demand and the patterns', async () => {
      const fixture = await render(CuttingWorkspaceComponent);

      expect(api['getJob']).toHaveBeenCalledWith('j-1');
      expect(root(fixture).querySelector('[data-test="kpi-strip"]')).not.toBeNull();
      expect(root(fixture).querySelectorAll('[data-test="demand-row"]')).toHaveLength(2);
      expect(root(fixture).querySelector('[data-test="job-status"]')?.textContent).toContain(
        'CUTTING.V.Solved',
      );
    });

    it('solves the job and jumps to the patterns', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      const component = fixture.componentInstance as unknown as {
        solve(simulate: boolean): Promise<void>;
        tab: () => number;
        feedback: () => { type: string; key: string } | null;
      };

      await component.solve(false);

      expect(api['solve']).toHaveBeenCalledWith('j-1', {});
      expect(component.tab()).toBe(1);
      expect(component.feedback()).toMatchObject({
        type: 'success',
        key: 'CUTTING.UI.workspace.solved',
      });
    });

    it('simulates without locking stock', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      const component = fixture.componentInstance as unknown as {
        solve(simulate: boolean): Promise<void>;
      };

      await component.solve(true);

      expect(api['solve']).toHaveBeenCalledWith('j-1', { simulate: true });
    });

    it('shows the refusal of the solver', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      api['solve'].mockReturnValue(problem('no_stock', 'No stock fits'));
      const component = fixture.componentInstance as unknown as {
        solve(simulate: boolean): Promise<void>;
        feedback: () => { type: string; text: string | null } | null;
      };

      await component.solve(false);
      fixture.detectChanges();

      expect(component.feedback()).toMatchObject({ type: 'error', text: 'No stock fits' });
      expect(root(fixture).querySelector('[data-test="feedback"]')?.textContent).toContain(
        'No stock fits',
      );
    });

    it('locks the planner for an executed job', async () => {
      api['getJob'].mockReturnValue(of(wrap(job('j-1', { status: 'Executed' }))));
      const fixture = await render(CuttingWorkspaceComponent);

      expect(
        (root(fixture).querySelector('[data-test="solve"]') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (root(fixture).querySelector('[data-test="simulate"]') as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(root(fixture).querySelector('[data-test="cancel-job"]')).toBeNull();
    });

    it('marks a simulation and keeps its execution locked', async () => {
      api['getJob'].mockReturnValue(of(wrap(job('j-1', { simulation: true }))));
      const fixture = await render(CuttingWorkspaceComponent);

      expect(root(fixture).querySelector('[data-test="simulation-tag"]')).not.toBeNull();
    });

    it('saves the parameters of the job', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      const component = fixture.componentInstance as unknown as {
        saveParameters(value: ReturnType<typeof parameters>): Promise<void>;
        paramsOpen: { (): boolean; set(value: boolean): void };
      };

      component.paramsOpen.set(true);
      await component.saveParameters(parameters({ blade_kerf_mm: 4 }));

      expect(api['saveJob']).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Window frames', material: 'Aluminium', blade_kerf_mm: 4 }),
        'j-1',
      );
      expect(component.paramsOpen()).toBe(false);
    });

    it('confirms a cut, keeps its labels and then executes the pattern', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      const component = fixture.componentInstance as unknown as {
        confirmStep(pattern: ReturnType<typeof barPattern>, step: number): Promise<void>;
        confirmPattern(
          pattern: ReturnType<typeof barPattern>,
          location: string | null,
        ): Promise<void>;
        labels: () => { placement_id: string }[];
      };
      const pattern = barPattern();

      await component.confirmStep(pattern, 1);
      expect(api['confirmStep']).toHaveBeenCalledWith('j-1', 'p-1', 1);
      expect(component.labels().map((entry) => entry.placement_id)).toEqual(['pl-1']);

      await component.confirmPattern(pattern, ' RACK-B2 ');
      expect(api['confirmPattern']).toHaveBeenCalledWith('j-1', 'p-1', { location: 'RACK-B2' });
      expect(component.labels().map((entry) => entry.placement_id)).toEqual(['pl-9']);
    });

    it('downloads an export', async () => {
      const fixture = await render(CuttingWorkspaceComponent);
      URL.createObjectURL = vi.fn(() => 'blob:cut');
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const component = fixture.componentInstance as unknown as {
        download(format: string): Promise<unknown>;
      };

      await component.download('dxf');

      expect(api['exportJob']).toHaveBeenCalledWith('j-1', 'dxf');
    });

    it('reports a job that cannot be read', async () => {
      api['getJob'].mockReturnValue(problem('job_not_found', 'Missing', 404));
      const fixture = await render(CuttingWorkspaceComponent);

      expect(root(fixture).querySelector('[data-test="load-error"]')?.textContent).toContain(
        'Missing',
      );
    });
  });

  describe('remnants', () => {
    it('lists the remnants with status, location and the summary', async () => {
      const fixture = await render(CuttingRemnantsComponent);

      expect(api['listRemnants']).toHaveBeenCalled();
      expect(root(fixture).querySelectorAll('[data-test="remnant-row"]')).toHaveLength(3);
      expect(text(fixture)).toContain('RM-r-1');
      expect(root(fixture).querySelector('[data-test="summary"]')?.textContent).toContain('2');
    });

    it('offers edit and delete only on remnants in stock and the defect editor only on slabs', async () => {
      const fixture = await render(CuttingRemnantsComponent);

      expect(root(fixture).querySelectorAll('[data-test="edit-remnant"]')).toHaveLength(2);
      expect(root(fixture).querySelectorAll('[data-test="edit-defects"]')).toHaveLength(1);
      expect(root(fixture).querySelectorAll('[data-test="remove-remnant"]')).toHaveLength(2);
    });

    it('filters by search text, status and minimum length', async () => {
      const fixture = await render(CuttingRemnantsComponent);
      const component = fixture.componentInstance as unknown as {
        search: { set(value: string): void };
        status: { set(value: string | null): void };
        minLength: { set(value: number | null): void };
        reload(): Promise<void>;
      };

      component.search.set('RM-');
      component.status.set('Available');
      component.minLength.set(800);
      await component.reload();

      expect(api['listRemnants']).toHaveBeenLastCalledWith(
        expect.objectContaining({
          per_page: 50,
          search: 'RM-',
          status: 'Available',
          min_length: 800,
        }),
      );
    });

    it('creates a remnant and shows the refusal of a duplicate barcode', async () => {
      const fixture = await render(CuttingRemnantsComponent);
      const component = fixture.componentInstance as unknown as {
        openEdit(lot: null): void;
        patch(change: Record<string, unknown>): void;
        save(): Promise<void>;
        editOpen: () => boolean;
        dialogError: () => { text: string | null } | null;
      };

      component.openEdit(null);
      component.patch({ material: 'Aluminium', length_mm: 900, barcode: 'RM-X' });
      await component.save();
      expect(api['saveRemnant']).toHaveBeenCalledWith(
        expect.objectContaining({ barcode: 'RM-X', material: 'Aluminium', length_mm: 900 }),
        null,
      );
      expect(component.editOpen()).toBe(false);

      api['saveRemnant'].mockReturnValue(problem('barcode_in_use', 'Barcode used'));
      component.openEdit(null);
      component.patch({ material: 'Aluminium', length_mm: 900 });
      await component.save();
      expect(component.editOpen()).toBe(true);
      expect(component.dialogError()?.text).toBe('Barcode used');
    });

    it('saves the defect zones of a slab', async () => {
      const fixture = await render(CuttingRemnantsComponent);
      const component = fixture.componentInstance as unknown as {
        openDefects(lot: ReturnType<typeof slab>): void;
        saveDefects(lot: ReturnType<typeof slab>, zones: unknown[]): Promise<void>;
        defectLot: () => unknown;
      };

      component.openDefects(slab('r-2'));
      expect(component.defectLot()).not.toBeNull();
      await component.saveDefects(slab('r-2'), [{ x: 1, y: 1, width: 5, height: 5 }]);

      expect(api['saveDefectZones']).toHaveBeenCalledWith('r-2', [
        { x: 1, y: 1, width: 5, height: 5 },
      ]);
      expect(component.defectLot()).toBeNull();
    });

    it('builds the editable copy and the payload of a remnant', () => {
      expect(draftOfRemnant(null)).toMatchObject({ id: null, kind: 'LINEAR', status: 'Available' });
      expect(
        remnantPayload({
          ...draftOfRemnant(null),
          material: ' Alu ',
          length_mm: 900,
          barcode: ' ',
        }),
      ).toMatchObject({ material: 'Alu', length_mm: 900, barcode: null });

      const edited = remnantPayload(draftOfRemnant(remnantLot('r-1')));
      expect(edited).not.toHaveProperty('barcode');
      expect(edited).toMatchObject({ status: 'Available', location: 'RACK-A1', unit_cost: 25 });
    });
  });

  describe('defect editor', () => {
    it('adds a dragged zone, removes one by click and saves the list', () => {
      const fixture = TestBed.createComponent(CuttingDefectEditorComponent);
      fixture.componentRef.setInput('lot', slab());
      fixture.detectChanges();
      const saved: unknown[][] = [];
      fixture.componentInstance.saved.subscribe((value) => saved.push(value));
      const component = fixture.componentInstance as unknown as {
        zones: { (): { x: number }[]; set(value: unknown[]): void };
        anchor: { set(value: [number, number] | null): void };
        finish(
          event: { clientX: number; clientY: number },
          svg: { getBoundingClientRect(): unknown },
        ): void;
        remove(index: number): void;
      };

      expect(root(fixture).querySelectorAll('[data-test="zone"]')).toHaveLength(1);

      component.anchor.set([500, 300]);
      component.finish(
        { clientX: 700, clientY: 400 },
        { getBoundingClientRect: () => ({ left: 0, top: 0, width: 2000, height: 1000 }) },
      );
      fixture.detectChanges();
      expect(component.zones()).toHaveLength(2);
      expect(root(fixture).querySelectorAll('[data-test="zone"]')).toHaveLength(2);

      component.remove(0);
      fixture.detectChanges();
      expect(component.zones()).toHaveLength(1);

      (root(fixture).querySelector('[data-test="save-zones"]') as HTMLButtonElement).click();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toHaveLength(1);
    });

    it('clears every zone', () => {
      const fixture = TestBed.createComponent(CuttingDefectEditorComponent);
      fixture.componentRef.setInput('lot', slab());
      fixture.detectChanges();

      (root(fixture).querySelector('[data-test="clear-zones"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(root(fixture).querySelectorAll('[data-test="zone"]')).toHaveLength(0);
      expect(root(fixture).querySelector('[data-test="zone-count"]')?.textContent).toContain('0');
    });
  });

  describe('stock profiles', () => {
    it('lists the profiles with the available quantity', async () => {
      const fixture = await render(CuttingStockComponent);

      expect(root(fixture).querySelectorAll('[data-test="profile-row"]')).toHaveLength(2);
      expect(text(fixture)).toContain('∞');
      expect(root(fixture).querySelectorAll('[data-test="profile-row"]')[1].textContent).toContain(
        '4',
      );
    });

    it('creates a sheet profile and shows a duplicate code refusal', async () => {
      const fixture = await render(CuttingStockComponent);
      const component = fixture.componentInstance as unknown as {
        openEdit(profile: null): void;
        patch(change: Record<string, unknown>): void;
        save(): Promise<void>;
        valid: () => boolean;
        dialogError: () => { text: string | null } | null;
      };

      component.openEdit(null);
      component.patch({
        code: 'MDF-2800',
        name: 'MDF',
        kind: 'SHEET',
        material: 'MDF',
        length_mm: 2800,
      });
      expect(component.valid()).toBe(false);
      component.patch({ width_mm: 2070 });
      expect(component.valid()).toBe(true);
      await component.save();
      expect(api['saveProfile']).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'MDF-2800', kind: 'SHEET', width_mm: 2070 }),
        null,
      );

      api['saveProfile'].mockReturnValue(problem('profile_code_in_use', 'Code used'));
      await component.save();
      expect(component.dialogError()?.text).toBe('Code used');
    });

    it('builds and validates the profile draft', () => {
      const draft = draftOfProfile(null);

      expect(isProfileValid(draft)).toBe(false);
      expect(
        isProfileValid({ ...draft, code: 'A', name: 'A', material: 'Alu', length_mm: 6000 }),
      ).toBe(true);
      expect(
        profilePayload({
          ...draft,
          code: ' A ',
          name: 'A',
          material: 'Alu',
          length_mm: 6000,
          width_mm: 40,
        }),
      ).toMatchObject({ code: 'A', width_mm: null, kind: 'LINEAR' });
      expect(profilePayload(draftOfProfile(profile('1')))).not.toHaveProperty('code');
    });
  });
});
