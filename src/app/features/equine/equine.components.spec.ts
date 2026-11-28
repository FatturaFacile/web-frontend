import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrmApiService, EqSilhouette, EquineApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { EquineBillingComponent } from './equine-billing.component';
import {
  blankLot,
  blankVisit,
  EquineClinicalComponent,
  lotPayload,
  visitPayload,
} from './equine-clinical.component';
import { EquineDashboardComponent } from './equine-dashboard.component';
import { EquineDossierDetailComponent } from './equine-dossier-detail.component';
import { EquineDossiersComponent } from './equine-dossiers.component';
import { draftOf, payloadOfDraft } from './equine-identity-form.component';
import {
  EquineMedicationDrawerComponent,
  PREVIEW_DEBOUNCE_MS,
  usableLots,
} from './equine-medication-drawer.component';
import { EquinePpeWizardComponent } from './equine-ppe-wizard.component';
import {
  blankCycle,
  cyclePayload,
  EquineReproductionComponent,
} from './equine-reproduction.component';
import { EquineSharesEditorComponent } from './equine-shares-editor.component';
import { EquineSilhouetteComponent } from './equine-silhouette.component';
import { EquineStableComponent } from './equine-stable.component';
import { EquineClinicalStore, EquineLookupStore } from './equine.stores';
import {
  box,
  compliance,
  cryoMap,
  cycle,
  detail,
  dictionary,
  dossier,
  feedingRow,
  lot,
  medication,
  pageMeta,
  preview,
  scheduleRow,
  share,
  syndicatePreview,
  translateSpy,
  visit,
  wrap,
} from './equine.testing';

describe('equine screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      listDossiers: vi.fn(() =>
        of(wrap([dossier('d-1'), dossier('d-2', { food_chain_status: 'NON_DPA' })], pageMeta)),
      ),
      getCompliance: vi.fn(() => of(wrap(compliance()))),
      getDossier: vi.fn(() => of(wrap(detail('d-1')))),
      setFoodChain: vi.fn(() => {
        // The lock is applied by the API: the store reads the dossier again to show it.
        api['getDossier'].mockReturnValue(
          of(wrap(detail('d-1', { food_chain_status: 'NON_DPA', food_chain_locked: true }))),
        );
        return of(wrap(null));
      }),
      saveShares: vi.fn(() => of(wrap([]))),
      listVisits: vi.fn(() =>
        of(wrap([visit('v-1'), visit('v-2', { visit_type: 'PRE_PURCHASE_EXAM_PPE' })])),
      ),
      listMedications: vi.fn(() => of(wrap([medication('m-1')]))),
      listLots: vi.fn(() => of(wrap([lot('l-1')]))),
      previewMedication: vi.fn(() => of(wrap(preview()))),
      savePpe: vi.fn(() =>
        of(
          wrap({
            id: 'p-1',
            visit_id: 'v-2',
            dossier_id: 'd-1',
            status: 'DRAFT',
            stages_completed: [],
          }),
        ),
      ),
      listCycles: vi.fn(() => of(wrap([cycle('c-1')]))),
      getCycle: vi.fn(() => of(wrap(cycle('c-1')))),
      getCryoMap: vi.fn(() => of(wrap(cryoMap()))),
      listShipments: vi.fn(() => of(wrap([]))),
      listBoxes: vi.fn(() =>
        of(wrap([box('1'), box('2', { zone: 'ISOLATION', status: 'QUARANTINE' })])),
      ),
      getFeedingSheet: vi.fn(() => of(wrap([feedingRow('A1')]))),
      getFarrierSchedule: vi.fn(() => of(wrap([scheduleRow('d-1')]))),
      listDiary: vi.fn(() => of(wrap([]))),
      getSyndicatePreview: vi.fn(() => of(wrap(syndicatePreview()))),
      generateInvoices: vi.fn(() =>
        of(
          wrap({
            batch_id: 'b-1',
            invoices: [
              {
                owner_customer_id: 'c-1',
                owner_name: 'Anna',
                invoice_id: 'i-1',
                channel: 'QR_BILL',
                health_expense_flag: true,
                net: '500.00',
                vat: '110.00',
                gross: '610.00',
              },
            ],
          }),
        ),
      ),
    };
    const params = convertToParamMap({ id: 'd-1' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        EquineClinicalStore,
        { provide: EquineApiService, useValue: api },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(params),
            snapshot: { paramMap: params, queryParamMap: convertToParamMap({ dossier: 'd-1' }) },
          },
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

  it('shows the compliance counters, the anti-doping banner and the deadlines table', async () => {
    const element = root(await render(EquineDashboardComponent));

    expect(element.querySelector('[data-test="kpi-OVERDUE"]')?.textContent).toContain('1');
    expect(element.querySelector('[data-test="kpi-MISSING"]')?.textContent).toContain('3');
    expect(element.querySelector('[data-test="antidoping-banner"]')).not.toBeNull();
    expect(element.querySelectorAll('[data-test="compliance-row"]')).toHaveLength(2);
    expect(element.textContent).toContain('EQUINE.V.FEI_FLU');
  });

  it('filters the compliance table by status', async () => {
    const fixture = await render(EquineDashboardComponent);
    const component = fixture.componentInstance as unknown as {
      statusFilter: { set(value: string | null): void };
    };

    component.statusFilter.set('MISSING');
    fixture.detectChanges();

    expect(root(fixture).querySelectorAll('[data-test="compliance-row"]')).toHaveLength(1);
  });

  it('lists the dossiers with their food chain status', async () => {
    const element = root(await render(EquineDossiersComponent));

    expect(element.querySelectorAll('[data-test="dossier-row"]')).toHaveLength(2);
    expect(element.textContent).toContain('EQUINE.V.NON_DPA');
    expect(element.textContent).toContain('380123ABC456DEF');
  });

  it('asks for a confirmation before the irreversible NON_DPA status and locks the selector afterwards', async () => {
    const fixture = await render(EquineDossierDetailComponent);
    const component = fixture.componentInstance as unknown as {
      onChoice(status: 'DPA' | 'NON_DPA'): void;
      confirmNonDpa(): Promise<void>;
    };

    expect(api['getDossier']).toHaveBeenCalledWith('d-1');
    expect(root(fixture).querySelector('[data-test="food-chain-locked"]')).toBeNull();

    component.onChoice('NON_DPA');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.body.textContent).toContain('EQUINE.UI.foodChain.irreversibleTitle');
    expect(api['setFoodChain']).not.toHaveBeenCalled();

    await component.confirmNonDpa();
    fixture.detectChanges();

    expect(api['setFoodChain']).toHaveBeenCalledWith('d-1', 'NON_DPA');
    expect(root(fixture).querySelector('[data-test="food-chain-locked"]')).not.toBeNull();
    expect(root(fixture).querySelector('[data-test="food-chain-tag"]')?.textContent).toContain(
      'EQUINE.V.NON_DPA',
    );
  });

  describe('silhouette', () => {
    it('places a marker per tool, assigns socks to a limb and records the lameness grade', async () => {
      const fixture = await render(EquineSilhouetteComponent);
      const component = fixture.componentInstance as unknown as {
        tool: { set(value: 'whorl' | 'sock' | 'scar'): void };
        place(x: number, y: number): void;
        setLameness(limb: 'LF', grade: number): void;
      };

      component.place(50, 20);
      component.tool.set('sock');
      component.place(67, 80);
      component.setLameness('LF', 3);
      fixture.detectChanges();

      const element = root(fixture);
      expect(element.querySelectorAll('[data-test="mark-whorl"]')).toHaveLength(1);
      expect(element.querySelectorAll('[data-test="mark-sock"]')).toHaveLength(1);
      expect(element.querySelectorAll('[data-test="marker-list"] li')).toHaveLength(2);

      const value = fixture.componentInstance.value() as EqSilhouette;
      expect(value.whorls[0]).toMatchObject({ x: 50, y: 20 });
      expect(value.socks[0].limb).toBe('LF');
      expect(value.lameness.LF).toBe(3);
    });

    it('does not edit a read-only silhouette', async () => {
      const fixture = TestBed.createComponent(EquineSilhouetteComponent);
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();

      expect(root(fixture).querySelector('[data-test="tool"]')).toBeNull();
    });
  });

  describe('shares editor', () => {
    function shares() {
      const fixture = TestBed.createComponent(EquineSharesEditorComponent);
      fixture.componentRef.setInput('shares', [share('1', '60.0000'), share('2', '40.0000')]);
      fixture.detectChanges();
      return fixture;
    }

    it('accepts shares that total exactly 100 and emits them', () => {
      const fixture = shares();
      const saved = vi.fn();
      fixture.componentInstance.save.subscribe(saved);

      const element = root(fixture);
      expect(element.querySelector('[data-test="shares-alert"]')).toBeNull();
      expect(element.querySelector('[data-test="shares-total"]')?.textContent).toContain(
        '100.0000',
      );

      (element.querySelector('[data-test="save-shares"]') as HTMLButtonElement).click();
      expect(saved).toHaveBeenCalledTimes(1);
      expect(saved.mock.calls[0][0]).toHaveLength(2);
    });

    it('warns and disables saving while the shares do not total 100', () => {
      const fixture = shares();
      const element = root(fixture);
      const component = fixture.componentInstance as unknown as {
        patch(index: number, change: { percentage: number }): void;
      };

      (element.querySelector('[data-test="add-share"]') as HTMLButtonElement).click();
      component.patch(2, { percentage: 10 });
      fixture.detectChanges();

      expect(element.querySelector('[data-test="shares-alert"]')).not.toBeNull();
      expect(
        (element.querySelector('[data-test="save-shares"]') as HTMLButtonElement).disabled,
      ).toBe(true);
    });
  });

  describe('clinical', () => {
    it('lists the visits and offers the exam only on a pre-purchase visit', async () => {
      const element = root(await render(EquineClinicalComponent));

      expect(api['listVisits']).toHaveBeenCalled();
      expect(element.querySelectorAll('[data-test="visit-row"]')).toHaveLength(2);
      expect(element.querySelectorAll('[data-test="open-ppe"]')).toHaveLength(1);
    });

    it('builds the payload of a visit and refuses an incomplete one', () => {
      expect(visitPayload(blankVisit())).toBeNull();

      const payload = visitPayload({ ...blankVisit('d-1'), visit_type: 'LAMENESS_EXAM' });
      expect(payload?.dossier_id).toBe('d-1');
      expect(payload?.lameness).toBeNull();
      expect(payload?.admitted_at).toBeNull();

      const graded = visitPayload({
        ...blankVisit('d-1'),
        lameness: { LF: 2, RF: null, LH: null, RH: null },
        hospitalization_status: 'ADMITTED',
        admitted_at: '2028-03-01T09:00',
      });
      expect(graded?.lameness?.LF).toBe(2);
      expect(graded?.admitted_at).not.toBeNull();
    });

    it('builds the payload of a lot only when everything is filled in', () => {
      expect(lotPayload(blankLot())).toBeNull();
      expect(
        lotPayload({
          location_type: 'VAN',
          location_label: 'Van 1',
          product_name: 'Bute',
          substance_code: 'PHENYLBUTAZONE',
          lot_code: 'L1',
          expires_on: '2029-01-01',
          ml_total: 100,
          unit_cost_per_ml: 0.5,
        })?.location_type,
      ).toBe('VAN');
    });
  });

  describe('medication drawer', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('offers only unexpired lots of the substance with volume left', () => {
      const lots = [
        lot('1'),
        lot('2', { expires_on: '2000-01-01' }),
        lot('3', { ml_remaining: '0.00' }),
        lot('4', { substance_code: 'OTHER' }),
      ];

      expect(usableLots(lots, 'PHENYLBUTAZONE', '2028-03-01').map((item) => item.id)).toEqual([
        '1',
      ]);
    });

    it('asks for the preview once, after the debounce, when the form is complete', () => {
      vi.useFakeTimers();
      const fixture = TestBed.createComponent(EquineMedicationDrawerComponent);
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as {
        dossierId: { set(value: string): void };
        substanceCode: { set(value: string): void };
        route: { set(value: string): void };
        doseMl: { set(value: number): void };
      };

      component.dossierId.set('d-1');
      component.substanceCode.set('PHENYLBUTAZONE');
      component.route.set('INTRAVENOUS');
      component.doseMl.set(5);
      fixture.detectChanges();
      component.doseMl.set(6);
      fixture.detectChanges();

      expect(api['previewMedication']).not.toHaveBeenCalled();
      vi.advanceTimersByTime(PREVIEW_DEBOUNCE_MS);
      expect(api['previewMedication']).toHaveBeenCalledTimes(1);
      expect(api['previewMedication'].mock.calls[0][0]).toMatchObject({ dose_ml: 6 });
    });
  });

  describe('pre-purchase exam wizard', () => {
    async function wizard() {
      await TestBed.inject(EquineLookupStore).load();
      const fixture = TestBed.createComponent(EquinePpeWizardComponent);
      fixture.componentRef.setInput('visit', visit('v-2', { visit_type: 'PRE_PURCHASE_EXAM_PPE' }));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    it('starts on the rest examination and walks through the five stages', async () => {
      const fixture = await wizard();
      const component = fixture.componentInstance as unknown as { goTo(step: number): void };
      const element = root(fixture);

      expect(element.querySelector('[data-test="stage-1"]')).not.toBeNull();
      expect(element.querySelectorAll('nz-step')).toHaveLength(6);

      component.goTo(2);
      fixture.detectChanges();
      expect(element.querySelectorAll('[data-test="flexion-row"]')).toHaveLength(2);

      component.goTo(4);
      fixture.detectChanges();
      expect(element.querySelectorAll('[data-test="projection-row"]')).toHaveLength(2);
      expect(element.querySelector('[data-test="radiography-progress"]')?.textContent).toContain(
        'EQUINE.UI.ppe.radiographyProgress',
      );
    });

    it('saves the flexion matrix of the stage as tests', async () => {
      const fixture = await wizard();
      const component = fixture.componentInstance as unknown as {
        goTo(step: number): void;
        patchCell(test: string, limb: 'LF', change: { baseline?: number; post?: number }): void;
        saveStage(visitId: string): Promise<void>;
      };

      component.goTo(2);
      component.patchCell('DISTAL_LIMB', 'LF', { baseline: 1, post: 3 });
      await component.saveStage('v-2');

      expect(api['savePpe']).toHaveBeenCalledWith('v-2', {
        stage_3_flexion: {
          tests: [{ test: 'DISTAL_LIMB', limb: 'LF', baseline_aaep: 1, post_flexion_aaep: 3 }],
        },
      });
    });

    it('keeps the complete and sign button disabled until the conclusion is filled in', async () => {
      const fixture = await wizard();
      const component = fixture.componentInstance as unknown as {
        goTo(step: number): void;
        suitability: { set(value: string): void };
        finalAssessment: { set(value: string): void };
        signedBy: { set(value: string): void };
      };

      component.goTo(5);
      fixture.detectChanges();
      const button = () =>
        root(fixture).querySelector('[data-test="ppe-complete"]') as HTMLButtonElement;
      expect(button().disabled).toBe(true);

      component.suitability.set('SUITABLE');
      component.finalAssessment.set('Fit for the intended use');
      component.signedBy.set('Dr. Bianchi');
      fixture.detectChanges();

      expect(button().disabled).toBe(false);
    });
  });

  describe('reproduction', () => {
    it('lists the cycles with the live foal guarantee and the twin alert', async () => {
      const element = root(await render(EquineReproductionComponent));

      expect(element.querySelectorAll('[data-test="cycle-row"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="lfg-hours"]')).not.toBeNull();
      expect(element.querySelector('[data-test="twin-alert"]')).not.toBeNull();
    });

    it('opens a cycle with the follicle chart and the LFG tracker', async () => {
      const fixture = await render(EquineReproductionComponent);
      const component = fixture.componentInstance as unknown as {
        openCycle(id: string): Promise<void>;
      };

      await component.openCycle('c-1');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['getCycle']).toHaveBeenCalledWith('c-1');
      expect(document.body.querySelectorAll('[data-test="follicle-row"]')).toHaveLength(1);
      expect(document.body.querySelector('[data-test="lfg-tracker"]')).not.toBeNull();
      expect(document.body.querySelector('[data-test="cycle-twin-alert"]')).not.toBeNull();
    });

    it('builds the payload of a cycle once a mare is chosen', () => {
      expect(cyclePayload(blankCycle())).toBeNull();
      expect(
        cyclePayload({ ...blankCycle(), mare_dossier_id: 'd-1', stallion_name: ' Zeus ' }),
      ).toMatchObject({
        mare_dossier_id: 'd-1',
        stallion_name: 'Zeus',
        stallion_ueln: null,
      });
    });
  });

  describe('stable', () => {
    it('draws one card per box coloured by status and filters by zone', async () => {
      const fixture = await render(EquineStableComponent);
      const element = root(fixture);
      const component = fixture.componentInstance as unknown as {
        zoneFilter: { set(value: string | null): void };
      };

      expect(element.querySelectorAll('[data-test="box-card"]')).toHaveLength(2);
      expect(element.querySelector('.box-card.status-QUARANTINE')).not.toBeNull();

      component.zoneFilter.set('ISOLATION');
      fixture.detectChanges();

      expect(element.querySelectorAll('[data-test="box-card"]')).toHaveLength(1);
    });
  });

  describe('billing', () => {
    it('previews the unbilled expenses with the split of the co-owners (50/30/20)', async () => {
      const element = root(await render(EquineBillingComponent));

      expect(api['getSyndicatePreview']).toHaveBeenCalledWith({
        dossier_id: 'd-1',
        from: expect.stringMatching(/^\d{4}-\d{2}-01$/),
        to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      });
      expect(element.querySelectorAll('[data-test="share-tag"]')).toHaveLength(3);
      expect(element.querySelectorAll('[data-test="expense-row"]')).toHaveLength(1);
      expect(element.querySelectorAll('[data-test="owner-total"]')).toHaveLength(3);
      expect(element.querySelector('[data-test="grand-total"]')?.textContent).toContain('1,220.00');
    });

    it('generates one invoice per owner and shows the channel and the health expense flag', async () => {
      const fixture = await render(EquineBillingComponent);
      const element = root(fixture);

      (element.querySelector('[data-test="generate"]') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['generateInvoices']).toHaveBeenCalledTimes(1);
      expect(element.querySelectorAll('[data-test="invoice-row"]')).toHaveLength(1);
      expect(element.textContent).toContain('EQUINE.V.QR_BILL');
      expect(element.querySelector('[data-test="health-flag"]')).not.toBeNull();
    });
  });

  describe('identity form', () => {
    it('trims the text, blanks become null and the silhouette carries the coat colour', () => {
      const draft = { ...draftOf(detail('d-1')), name: '  Luna  ', breed: '  ', coat_color: 'bay' };
      const payload = payloadOfDraft(draft, false);

      expect(payload.name).toBe('Luna');
      expect(payload.breed).toBeNull();
      expect(payload.fei_silhouette_markings?.coat_color).toBe('bay');
      expect('owner_customer_id' in payload).toBe(false);
      expect(payloadOfDraft({ ...draft, owner_customer_id: 'c-1' }, true).owner_customer_id).toBe(
        'c-1',
      );
    });

    it('starts a new dossier on the Italian jurisdiction with empty fields', () => {
      const draft = draftOf(null);

      expect(draft.name).toBe('');
      expect(draft.jurisdiction).toBe('IT');
      expect(draft.silhouette.whorls).toEqual([]);
    });
  });
});
