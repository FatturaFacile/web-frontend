import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StatisticalSurveysApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { SvyFieldDrawerComponent } from './statistical-surveys-field-drawer.component';
import {
  SvyMappingsComponent,
  draftOfMapping,
  payloadOfMappingDraft,
} from './statistical-surveys-mappings.component';
import {
  SvyObligationFormComponent,
  draftOfObligation,
  isObligationDraftValid,
  payloadOfObligationDraft,
} from './statistical-surveys-obligation-form.component';
import { SvyObligationsComponent } from './statistical-surveys-obligations.component';
import { SvyRunComponent } from './statistical-surveys-run.component';
import {
  SvySeedCalendarComponent,
  draftOfSeedCalendar,
  payloadOfSeedCalendar,
} from './statistical-surveys-seed-calendar.component';
import {
  SvySubmissionComponent,
  draftOfSubmission,
} from './statistical-surveys-submission.component';
import { SvyCatalogStore, SvyDrilldownStore, SvyRunStore } from './statistical-surveys.stores';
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
  translateSpy,
} from './statistical-surveys.testing';

const problem = (status: number, detail: string) =>
  throwError(() => new HttpErrorResponse({ status, error: { status, detail } }));

describe('statistical surveys screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getCatalog: vi.fn(() => of(catalog())),
      getDashboard: vi.fn(() => of(dashboard())),
      listObligations: vi.fn(() =>
        of(
          pageOf([
            obligation('o-1'),
            obligation('o-2', {
              status: 'SUBMITTED',
              latest_run: null,
              is_sanctionable: false,
              days_to_deadline: -3,
              is_overdue: true,
            }),
          ]),
        ),
      ),
      createObligation: vi.fn(() => of(obligation('o-3'))),
      updateObligation: vi.fn(() => of(obligation('o-1'))),
      deleteObligation: vi.fn(() => of(null)),
      seedCalendar: vi.fn(() => of({ created: [obligation('o-9')], skipped: 1 })),
      compile: vi.fn(() => of(run('r-new'))),
      getRun: vi.fn(() => of(run('r-1'))),
      overrideField: vi.fn(() => of(run('r-1', { plausibility_status: 'PASSED' }))),
      submitReceipt: vi.fn(() => of(run('r-1', { protocol_receipt_number: 'P-77' }))),
      exportRun: vi.fn(() => of({ blob: new Blob(['x']), filename: 'besta.xml' })),
      getDrilldown: vi.fn(() => of({ drilldown: drilldown(), meta: pageMeta })),
      listMappings: vi.fn(() =>
        of(
          pageOf([
            mapping('m-1'),
            mapping('m-2', { is_system_default: true, field_code: 'STAFF' }),
          ]),
        ),
      ),
      createMapping: vi.fn(() => of(mapping('m-3'))),
      updateMapping: vi.fn(() => of(mapping('m-1'))),
      deleteMapping: vi.fn(() => of(null)),
    };
    const params = convertToParamMap({ runId: 'r-1' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: StatisticalSurveysApiService, useValue: api },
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
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  const root = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;

  describe('obligations dashboard', () => {
    it('shows the KPI cards and one row per obligation with its deadline', async () => {
      const element = root(await render(SvyObligationsComponent));

      expect(element.querySelector('[data-test="kpi-active"]')?.textContent).toContain('6');
      expect(element.querySelector('[data-test="kpi-upcoming"]')?.textContent).toContain('2');
      expect(element.querySelector('[data-test="kpi-sanctionable"]')?.textContent).toContain('1');
      expect(element.querySelector('[data-test="kpi-submitted"]')?.textContent).toContain('3');
      expect(element.querySelectorAll('[data-test="obligation-row"]')).toHaveLength(2);
      expect(element.textContent).toContain('STATSURVEY.V.SURVEY.BESTA');
      expect(element.textContent).toContain('STATSURVEY.UI.deadline.inDays');
      // A handed over obligation is done whatever its date.
      expect(element.textContent).toContain('STATSURVEY.UI.deadline.done');
      expect(element.querySelectorAll('[data-test="sanctionable-tag"]')).toHaveLength(1);
    });

    it('asks the KPIs for the year of the filter', async () => {
      await render(SvyObligationsComponent);

      expect(api['getDashboard']).toHaveBeenCalledWith(new Date().getFullYear());
      expect(api['listObligations']).toHaveBeenCalledWith(
        expect.objectContaining({ reference_year: new Date().getFullYear() }),
      );
    });

    it('filters by authority and drops a survey of another authority', async () => {
      const fixture = await render(SvyObligationsComponent);
      const component = fixture.componentInstance as unknown as {
        survey: { set(value: string | null): void; (): string | null };
        onAuthority(value: string | null): void;
      };

      component.survey.set('BESTA');
      component.onAuthority('ISTAT_IT');

      expect(component.survey()).toBeNull();
      expect(api['listObligations']).toHaveBeenLastCalledWith(
        expect.objectContaining({ authority: 'ISTAT_IT', page: 1 }),
      );
    });

    it('compiles the questionnaire and opens the cockpit of the new run', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = await render(SvyObligationsComponent);

      root(fixture).querySelector<HTMLButtonElement>('[data-test="compile"]')?.click();
      await fixture.whenStable();

      expect(api['compile']).toHaveBeenCalledWith('o-1');
      expect(navigate).toHaveBeenCalledWith(['/statistical-surveys/runs', 'r-new']);
    });

    it('disables compile on a handed over obligation, and download and receipt without a run', async () => {
      const element = root(await render(SvyObligationsComponent));
      const rows = element.querySelectorAll('[data-test="obligation-row"]');
      const second = rows[1];

      expect(second.querySelector<HTMLButtonElement>('[data-test="compile"]')?.disabled).toBe(true);
      expect(second.querySelector<HTMLButtonElement>('[data-test="download"]')?.disabled).toBe(
        true,
      );
      expect(second.querySelector<HTMLButtonElement>('[data-test="receipt"]')?.disabled).toBe(true);
      expect(second.querySelector<HTMLButtonElement>('[data-test="inspect"]')?.disabled).toBe(true);
      expect(rows[0].querySelector('a[data-test="inspect"]')?.getAttribute('href')).toContain(
        '/statistical-surveys/runs/r-o-1',
      );
    });

    it('downloads the official file of the latest run', async () => {
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const fixture = await render(SvyObligationsComponent);

      root(fixture).querySelector<HTMLButtonElement>('[data-test="download"]')?.click();
      await fixture.whenStable();

      expect(api['exportRun']).toHaveBeenCalledWith('r-o-1');
    });

    it('opens the receipt modal on the run of the obligation', async () => {
      const fixture = await render(SvyObligationsComponent);

      root(fixture).querySelector<HTMLButtonElement>('[data-test="receipt"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['getRun']).toHaveBeenCalledWith('r-o-1');
      expect(document.body.textContent).toContain('STATSURVEY.UI.submission.title');
    });

    it('shows the refusal of the API when the compile is rejected', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      api['compile'].mockReturnValue(problem(422, 'The obligation is already submitted'));
      const fixture = await render(SvyObligationsComponent);

      root(fixture).querySelector<HTMLButtonElement>('[data-test="compile"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(navigate).not.toHaveBeenCalled();
      expect(root(fixture).querySelector('[data-test="feedback"]')?.textContent).toContain(
        'The obligation is already submitted',
      );
    });

    it('creates an obligation from the form and refreshes the list', async () => {
      const fixture = await render(SvyObligationsComponent);
      const component = fixture.componentInstance as unknown as {
        saveObligation(payload: unknown): Promise<void>;
        formOpen: { set(value: boolean): void; (): boolean };
      };
      component.formOpen.set(true);
      api['listObligations'].mockClear();

      await component.saveObligation({
        authority: 'UST_BFS_CH',
        survey_code: 'BESTA',
        periodicity: 'ANNUAL',
        reference_year: 2026,
        reference_period: '2026',
        mandatory_deadline: '2027-03-31',
      });

      expect(api['createObligation']).toHaveBeenCalled();
      expect(api['listObligations']).toHaveBeenCalled();
      expect(component.formOpen()).toBe(false);
    });

    it('seeds the annual calendar and shows how many obligations were created', async () => {
      const fixture = await render(SvyObligationsComponent);
      const component = fixture.componentInstance as unknown as {
        openSeed(): void;
        seed(payload: unknown): Promise<void>;
        seedResult(): { created: unknown[]; skipped: number } | null;
      };

      component.openSeed();
      await component.seed({ year: 2027, authorities: ['UST_BFS_CH', 'ISTAT_IT'] });
      fixture.detectChanges();

      expect(api['seedCalendar']).toHaveBeenCalledWith({
        year: 2027,
        authorities: ['UST_BFS_CH', 'ISTAT_IT'],
      });
      expect(component.seedResult()?.skipped).toBe(1);
    });

    it('deletes an obligation after the confirmation', async () => {
      const fixture = await render(SvyObligationsComponent);

      await (fixture.componentInstance as unknown as { remove(o: unknown): Promise<void> }).remove(
        obligation('o-2'),
      );

      expect(api['deleteObligation']).toHaveBeenCalledWith('o-2');
    });
  });

  describe('questionnaire cockpit', () => {
    it('shows the survey, the authority badge, the period and the workflow', async () => {
      const element = root(await render(SvyRunComponent));

      expect(api['getRun']).toHaveBeenCalledWith('r-1');
      expect(element.querySelector('[data-test="survey-title"]')?.textContent).toContain(
        'STATSURVEY.V.SURVEY.BESTA',
      );
      expect(element.querySelector('[data-test="authority-badge"]')?.textContent).toContain('🇨🇭');
      expect(element.querySelector('[data-test="authority-badge"]')?.textContent).toContain(
        'STATSURVEY.V.AUTHORITY.UST_BFS_CH',
      );
      expect(element.querySelector('[data-test="run-meta"]')?.textContent).toContain('2026');
      expect(element.querySelector('[data-test="workflow"]')).not.toBeNull();
    });

    it('lists the plausibility checks with a link to the field concerned', async () => {
      const element = root(await render(SvyRunComponent));

      expect(element.querySelector('[data-test="plausibility-banner"]')?.textContent).toContain(
        'STATSURVEY.V.PLAUSIBILITY_STATUS.WARNINGS',
      );
      expect(element.querySelectorAll('[data-test="plausibility-check"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="plausibility-check"]')?.textContent).toContain(
        'Message WAGES_RATIO',
      );
      expect(element.querySelector('[data-test="jump-link"]')?.textContent).toContain(
        'STATSURVEY.FIELD.WAGES',
      );
      expect(element.querySelector('[data-test="plausibility-passed"]')).not.toBeNull();
    });

    it('jumps to the tab of the field and marks the row', async () => {
      const fixture = await render(SvyRunComponent);
      const component = fixture.componentInstance as unknown as {
        activeTab(): number;
        jumped(): string | null;
      };

      root(fixture).querySelector<HTMLButtonElement>('[data-test="jump-link"]')?.click();
      fixture.detectChanges();

      expect(component.activeTab()).toBe(1);
      expect(component.jumped()).toBe('WAGES');
    });

    it('makes every computed number a keyboard reachable button that opens the drawer', async () => {
      const fixture = await render(SvyRunComponent);
      const button = root(fixture).querySelector<HTMLButtonElement>('[data-test="value-button"]');

      expect(button?.tagName).toBe('BUTTON');
      expect(button?.type).toBe('button');
      expect(button?.getAttribute('aria-label')).toContain('STATSURVEY.UI.cockpit.openDrilldown');

      button?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['getDrilldown']).toHaveBeenCalledWith('r-1', 'f-revenue', 1, 25);
      expect(document.body.textContent).toContain('STATSURVEY.UI.drawer.formula');
    });

    it('reports a run that cannot be read', async () => {
      api['getRun'].mockReturnValue(problem(404, 'The run does not exist'));
      const element = root(await render(SvyRunComponent));

      expect(element.querySelector('[data-test="load-error"]')?.textContent).toContain(
        'The run does not exist',
      );
      expect(element.querySelector('[data-test="survey-title"]')).toBeNull();
    });
  });

  describe('field drawer', () => {
    async function openDrawer(fieldId: string) {
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');
      const fixture = TestBed.createComponent(SvyFieldDrawerComponent);
      fixture.componentRef.setInput('runId', 'r-1');
      fixture.componentRef.setInput('fieldId', fieldId);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    beforeEach(() => {
      TestBed.resetTestingModule();
      const params = convertToParamMap({ runId: 'r-1' });
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          SvyRunStore,
          SvyDrilldownStore,
          { provide: StatisticalSurveysApiService, useValue: api },
          {
            provide: ActivatedRoute,
            useValue: { paramMap: of(params), snapshot: { paramMap: params } },
          },
          { provide: TranslateService, useValue: translateSpy() },
          provideNzIcons(icons),
        ],
      });
    });

    it('shows the mapping and the underlying records of the field', async () => {
      await openDrawer('f-revenue');

      expect(api['getDrilldown']).toHaveBeenCalledWith('r-1', 'f-revenue', 1, 25);
      const text = document.body.textContent ?? '';
      expect(text).toContain('STATSURVEY.FORMULA.NET_BALANCE');
      expect(text).toContain('STATSURVEY.V.SOURCE_DOMAIN.ACCOUNTING_GL');
      expect(text).toContain('STATSURVEY.V.AGGREGATION.NET_BALANCE');
      expect(text).toContain('STATSURVEY.V.ROUNDING.THOUSANDS_CHF');
      expect(text).toContain('account_prefix');
      expect(text).toContain('STATSURVEY.COLUMN.amount');
      expect(document.querySelectorAll('[data-test="record-row"]')).toHaveLength(2);
    });

    it('does not save an override without a reason and saves it with one', async () => {
      const fixture = await openDrawer('f-wages');
      const component = fixture.componentInstance as unknown as {
        patch(change: { value?: number | null; reason?: string }): void;
        valid(): boolean;
        save(): Promise<void>;
      };

      component.patch({ value: 88 });
      expect(component.valid()).toBe(false);
      await component.save();
      expect(api['overrideField']).not.toHaveBeenCalled();

      component.patch({ reason: '  Audited by the fiduciary ' });
      expect(component.valid()).toBe(true);
      await component.save();

      expect(api['overrideField']).toHaveBeenCalledWith('r-1', 'f-wages', {
        manual_override_value: 88,
        override_reason: 'Audited by the fiduciary',
      });
      // The drill-down is read again after the override, and the run answers with the re-run plausibility.
      expect(api['getDrilldown']).toHaveBeenCalledTimes(2);
      expect(TestBed.inject(SvyRunStore).run()?.plausibility_status).toBe('PASSED');
    });

    it('clears an existing override', async () => {
      api['getRun'].mockReturnValue(
        of(
          run('r-1', {
            sections: [
              {
                section_code: 'personnel',
                label_key: 'STATSURVEY.SECTION.personnel',
                fields: [
                  field('f-wages', 'WAGES', {
                    section_code: 'personnel',
                    is_overridden: true,
                    manual_override_value: 90,
                    override_reason: 'Audited',
                  }),
                ],
              },
            ],
          }),
        ),
      );
      const fixture = await openDrawer('f-wages');
      const component = fixture.componentInstance as unknown as { clear(): Promise<void> };

      expect(document.querySelector('[data-test="override-clear"]')).not.toBeNull();
      await component.clear();

      expect(api['overrideField']).toHaveBeenCalledWith('r-1', 'f-wages', {
        manual_override_value: null,
        override_reason: null,
      });
    });
  });

  describe('submission and receipt', () => {
    async function openModal(runOverrides: Parameters<typeof run>[1] = {}) {
      api['getRun'].mockReturnValue(of(run('r-1', runOverrides)));
      const store = TestBed.inject(SvyRunStore);
      await store.load('r-1');
      const fixture = TestBed.createComponent(SvySubmissionComponent);
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    beforeEach(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          SvyRunStore,
          { provide: StatisticalSurveysApiService, useValue: api },
          { provide: TranslateService, useValue: translateSpy() },
          provideNzIcons(icons),
        ],
      });
    });

    const download = () => document.querySelector<HTMLButtonElement>('[data-test="download"]');

    it('blocks the download and explains why while the plausibility fails', async () => {
      await openModal({ plausibility_status: 'FAILED', export_blocked: true });

      expect(download()?.disabled).toBe(true);
      expect(document.querySelector('[data-test="export-blocked"]')?.textContent).toContain(
        'STATSURVEY.UI.submission.blockedExplanation',
      );
    });

    it('offers the download directly when the plausibility passed', async () => {
      await openModal({ plausibility_status: 'PASSED' });

      expect(download()?.disabled).toBe(false);
      expect(document.querySelector('[data-test="export-blocked"]')).toBeNull();
    });

    it('keeps the download available on warnings, behind a confirmation', async () => {
      await openModal({ plausibility_status: 'WARNINGS' });

      expect(download()?.disabled).toBe(false);
      download()?.click();
      expect(api['exportRun']).not.toHaveBeenCalled();
    });

    it('registers the receipt only with a protocol number', async () => {
      const fixture = await openModal({ protocol_receipt_number: null });
      const component = fixture.componentInstance as unknown as {
        patch(change: { protocolNumber?: string }): void;
        valid(): boolean;
        submit(): Promise<void>;
      };

      expect(component.valid()).toBe(false);
      await component.submit();
      expect(api['submitReceipt']).not.toHaveBeenCalled();

      component.patch({ protocolNumber: ' P-77 ' });
      await component.submit();

      expect(api['submitReceipt']).toHaveBeenCalledWith(
        'r-1',
        expect.objectContaining({ protocol_receipt_number: 'P-77', acknowledged: true }),
      );
    });

    it('refuses a receipt file of the wrong type', async () => {
      const fixture = await openModal();
      const component = fixture.componentInstance as unknown as {
        file: { set(value: File | null): void };
        valid(): boolean;
        fileError(): string | null;
        patch(change: { protocolNumber?: string }): void;
      };

      component.patch({ protocolNumber: 'P-1' });
      component.file.set(new File(['x'], 'receipt.exe'));

      expect(component.fileError()).toBe('type');
      expect(component.valid()).toBe(false);
    });
  });

  describe('mapping configuration', () => {
    it('lists the rules and offers no delete for a system default', async () => {
      const element = root(await render(SvyMappingsComponent));
      const rows = element.querySelectorAll('[data-test="mapping-row"]');

      expect(rows).toHaveLength(2);
      expect(rows[0].querySelector('[data-test="delete-rule"]')).not.toBeNull();
      expect(rows[1].querySelector('[data-test="delete-rule"]')).toBeNull();
      expect(rows[1].querySelector('[data-test="system-tag"]')).not.toBeNull();
      expect(element.textContent).toContain('STATSURVEY.V.SOURCE_DOMAIN.ACCOUNTING_GL');
    });

    it('opens a system rule read-only', async () => {
      const fixture = await render(SvyMappingsComponent);

      root(fixture).querySelectorAll<HTMLButtonElement>('[data-test="open-rule"]')[1].click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(document.querySelector('[data-test="readonly-note"]')).not.toBeNull();
      expect(document.querySelector('[data-test="drawer-save"]')).toBeNull();
    });

    it('creates a rule from a complete draft and refuses invalid filter JSON', async () => {
      const fixture = await render(SvyMappingsComponent);
      const component = fixture.componentInstance as unknown as {
        patch(change: object): void;
        valid(): boolean;
        save(): Promise<void>;
        openDrawer(rule: null): void;
      };

      component.openDrawer(null);
      component.patch({
        authority: 'ISTAT_IT',
        survey_code: 'ISTAT_SCI_PMI',
        section_code: 'revenue',
        field_code: 'TURNOVER',
        source_domain: 'SALES_INVOICES',
        aggregation_method: 'SUM_CREDIT',
        rounding_rule: 'NEAREST_INTEGER',
        filter_text: '{broken',
      });
      expect(component.valid()).toBe(false);

      component.patch({ filter_text: '{"channel": "retail"}' });
      expect(component.valid()).toBe(true);
      await component.save();

      expect(api['createMapping']).toHaveBeenCalledWith(
        expect.objectContaining({
          field_code: 'TURNOVER',
          source_filter_criteria: { channel: 'retail' },
          sign_multiplier: 1,
        }),
      );
    });

    it('deletes a custom rule', async () => {
      const fixture = await render(SvyMappingsComponent);

      await (
        fixture.componentInstance as unknown as { remove(rule: unknown): Promise<void> }
      ).remove(mapping('m-1'));

      expect(api['deleteMapping']).toHaveBeenCalledWith('m-1');
    });
  });

  describe('obligation form', () => {
    it('picks the periodicity of the survey for a new obligation', async () => {
      const fixture = TestBed.createComponent(SvyObligationFormComponent);
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      // The form reads the catalog its host page loads: load it the same way.
      await TestBed.inject(SvyCatalogStore).load();
      const component = fixture.componentInstance as unknown as {
        patch(change: object): void;
        onSurvey(code: string): void;
        draft(): { periodicity: string | null };
      };

      component.patch({ authority: 'UST_BFS_CH' });
      component.onSurvey('WS');

      expect(component.draft().periodicity).toBe('QUARTERLY');
    });
  });

  describe('seed calendar form', () => {
    it('emits the year and the authorities that were picked', async () => {
      const fixture = TestBed.createComponent(SvySeedCalendarComponent);
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      const emitted: unknown[] = [];
      fixture.componentInstance.generate.subscribe((payload) => emitted.push(payload));
      const component = fixture.componentInstance as unknown as {
        toggle(authority: string, checked: boolean): void;
        submit(): void;
      };

      component.toggle('ISTAT_IT', false);
      component.submit();

      expect(emitted).toEqual([
        { year: new Date().getFullYear() + 1, authorities: ['UST_BFS_CH'] },
      ]);
    });
  });
});

describe('form helpers', () => {
  it('builds the obligation payload only from a complete draft', () => {
    const empty = draftOfObligation(null);
    expect(isObligationDraftValid(empty)).toBe(false);
    expect(payloadOfObligationDraft(empty)).toBeNull();

    const draft = {
      ...empty,
      authority: 'ISTAT_IT' as const,
      survey_code: 'ISTAT_SCI_PMI' as const,
      periodicity: 'ANNUAL' as const,
      reference_period: ' 2026 ',
      mandatory_deadline: '2027-04-30',
      notes: '   ',
    };
    expect(payloadOfObligationDraft(draft)).toMatchObject({
      reference_period: '2026',
      mandatory_deadline: '2027-04-30',
      notes: null,
      is_sanctionable: false,
    });
    expect(payloadOfObligationDraft({ ...draft, mandatory_deadline: '30.04.2027' })).toBeNull();
    expect(payloadOfObligationDraft({ ...draft, reference_year: 1999 })).toBeNull();
  });

  it('starts the obligation form from the obligation being edited', () => {
    const draft = draftOfObligation(obligation('o-1', { notes: 'check', is_sanctionable: true }));

    expect(draft).toMatchObject({
      authority: 'UST_BFS_CH',
      survey_code: 'BESTA',
      mandatory_deadline: '2027-03-31',
      notes: 'check',
      is_sanctionable: true,
    });
  });

  it('needs a year in range and at least one authority to seed the calendar', () => {
    const draft = draftOfSeedCalendar(new Date(2026, 0, 1));

    expect(draft).toEqual({ year: 2027, authorities: ['UST_BFS_CH', 'ISTAT_IT'] });
    expect(payloadOfSeedCalendar(draft)).toEqual({
      year: 2027,
      authorities: ['UST_BFS_CH', 'ISTAT_IT'],
    });
    expect(payloadOfSeedCalendar({ ...draft, authorities: [] })).toBeNull();
    expect(payloadOfSeedCalendar({ ...draft, year: 1800 })).toBeNull();
    expect(payloadOfSeedCalendar({ ...draft, year: null })).toBeNull();
  });

  it('builds the mapping payload with trimmed field code and parsed filters', () => {
    const base = draftOfMapping(mapping('m-1'));

    expect(payloadOfMappingDraft(base)).toMatchObject({
      field_code: 'REVENUE',
      source_filter_criteria: { account_prefix: '3' },
      sign_multiplier: -1,
    });
    expect(payloadOfMappingDraft({ ...base, field_code: '  ' })).toBeNull();
    expect(payloadOfMappingDraft({ ...base, filter_text: '[1]' })).toBeNull();
    expect(payloadOfMappingDraft({ ...base, filter_text: '' })?.source_filter_criteria).toEqual({});
    expect(payloadOfMappingDraft(draftOfMapping(null))).toBeNull();
  });

  it('prefills the receipt form from the run', () => {
    expect(draftOfSubmission(null)).toMatchObject({ protocolNumber: '', acknowledged: true });
    expect(
      draftOfSubmission({ protocol_receipt_number: 'P-5', submitted_at: '2027-03-01T10:30:00Z' }),
    ).toMatchObject({ protocolNumber: 'P-5' });
  });
});
