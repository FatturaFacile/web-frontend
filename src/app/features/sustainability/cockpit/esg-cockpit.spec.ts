import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../../icons-provider';
import { EsgApiService, EsgDisclosureReport, EsgEmissionEntry, EsgFootprint, EsgReportingPeriod, EsgSocialGovernance, TranslateService } from '@core';
import { CarbonLedgerDrawerComponent } from './carbon-ledger-drawer.component';
import { EsgCockpitComponent } from './esg-cockpit.component';
import { EsgReportExportModalComponent } from './esg-report-export-modal.component';
import { scope2Tonnes, sharePercent, totalTonnes } from './esg-cockpit.util';
import { SocialGovernanceTabComponent } from './social-governance-tab.component';

const period: EsgReportingPeriod = {
  id: 'per-1',
  name: 'FY 2027',
  starts_on: '2027-01-01',
  ends_on: '2027-12-31',
  status: 'open',
  currency: 'EUR',
  year: 2027,
  standard: 'EU_CSRD_ESRS',
};

const footprint: EsgFootprint = {
  period: { id: 'per-1', name: 'FY 2027', starts_on: '2027-01-01', ends_on: '2027-12-31', status: 'open', year: 2027, standard: 'EU_CSRD_ESRS', legal_entity_id: null, currency: 'EUR' },
  totals: {
    scope_1_kg: '2000.0000',
    scope_2_kg: '1000.0000',
    scope_3_kg: '3000.0000',
    total_kg: '6000.0000',
    total_tco2e: '6.000',
    scope_1_tco2e: '2.000',
    scope_2_location_kg: '1000.0000',
    scope_2_market_kg: '3000.0000',
    scope_2_location_tco2e: '1.000',
    scope_2_market_tco2e: '3.000',
    scope_3_tco2e: '3.000',
  },
  scopes: [],
  scope2: { location_based_kg: '1000.0000', market_based_kg: '3000.0000', delta_kg: '2000.0000', delta_percent: '200.00' },
  categories: [
    { category: 'mobile_combustion', ghg_category: 'MobileFleet', scope: 1, scope_code: 'Scope1_Direct', co2e_kg: '2000.0000', tco2e: '2.000', share_percent: '33.33', records: 2, verified_records: 1 },
    { category: 'purchased_electricity', ghg_category: 'PurchasedElectricity', scope: 2, scope_code: 'Scope2_IndirectEnergy', co2e_kg: '1000.0000', tco2e: '1.000', share_percent: '16.67', records: 1, verified_records: 0 },
    { category: 'business_travel', ghg_category: 'BusinessTravelCat6', scope: 3, scope_code: 'Scope3_ValueChain', co2e_kg: '3000.0000', tco2e: '3.000', share_percent: '50.00', records: 4, verified_records: 4 },
  ],
  intensity: { currency: 'EUR', tco2e_per_million_revenue: '0.600', tco2e_per_revenue: '0.000000600', tco2e_per_fte: '0.240', total_tco2e: '6.000' },
  verification: { records: 7, verified_records: 5, verified_share_percent: '71.43' },
  data_quality: { records: 7, estimated_records: 1, estimated_kg: '100.0000', estimated_share_percent: '1.67' },
  previous: { period_id: 'per-0', period_name: 'FY 2026', totals: { total_kg: '5000.0000', total_tco2e: '5.000' }, delta: { scope_1: { absolute_kg: '0.0000', percent: '0.00' }, scope_2: { absolute_kg: '0.0000', percent: '0.00' }, scope_3: { absolute_kg: '0.0000', percent: '0.00' }, total: { absolute_kg: '1000.0000', percent: '20.00' } } },
  trend: [],
};

const entry: EsgEmissionEntry = {
  id: 'ent-1',
  reporting_period_id: 'per-1',
  scope: 2,
  scope_code: 'Scope2_IndirectEnergy',
  category: 'purchased_electricity',
  ghg_category: 'PurchasedElectricity',
  calculation_method: 'MarketBased',
  origin: 'ocr',
  activity_type: 'electricity_grid',
  activity_date: '2027-03-31',
  activity_quantity: '12000.0000',
  activity_unit: 'kWh',
  source_document_type: 'utility_bill',
  source_document_id: 'doc-1',
  source_document_number: 'BOL-42',
  source_document_date: '2027-03-31',
  emission_factor_id: 'fac-1',
  applied_factor_value: '0.25900000',
  factor_code: 'ISPRA-IT-IT-ELEC',
  factor_version: 1,
  factor_source: 'ISPRA',
  factor: { source_database: 'ISPRA_IT', region: 'IT', source_year: 2024, source_reference_url: 'https://www.isprambiente.gov.it', market_based_kg_co2e_per_unit: '0.46000000' },
  co2e_kg: '3108.0000',
  market_based_co2e_kg: '0.0000',
  formula: '12000.0000 kWh x 0.25900000 kgCO2e/kWh = 3108.0000 kgCO2e',
  data_quality: 'measured',
  site: null,
  reference: null,
  notes: null,
  is_verified: false,
  verified_by: null,
  verified_at: null,
  audit_trail_metadata: { meter_type: 'POD', guarantee_of_origin: true, formula: { expression: 'ignored' } },
  created_at: null,
};

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const translateSpy = { instant: vi.fn().mockImplementation((key: string) => key), translate: vi.fn().mockImplementation((key: string) => key) };

function configure(api: Record<string, unknown>, component: unknown): void {
  TestBed.configureTestingModule({
    imports: [component as typeof EsgCockpitComponent],
    providers: [
      { provide: EsgApiService, useValue: api },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy },
      provideRouter([]),
      provideNzIcons(icons),
    ],
  });
}

describe('ESG cockpit helpers', () => {
  it('computes Scope 2 and the total on the selected basis', () => {
    expect(scope2Tonnes(footprint, 'location')).toBe(1);
    expect(scope2Tonnes(footprint, 'market')).toBe(3);
    expect(totalTonnes(footprint, 'location')).toBe(6);
    expect(totalTonnes(footprint, 'market')).toBe(8);
    expect(sharePercent(3, 8)).toBe(37.5);
    expect(sharePercent(1, 0)).toBe(0);
  });
});

describe('EsgCockpitComponent', () => {
  const api = {
    getLegalEntities: vi.fn(),
    getPeriods: vi.fn(),
    getFootprint: vi.fn(),
    autoCalculate: vi.fn(),
    verifyPeriod: vi.fn(),
    publishPeriod: vi.fn(),
    getEntries: vi.fn(),
    getSocialGovernance: vi.fn(),
    getLibrary: vi.fn(),
    getReports: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getLegalEntities.mockReturnValue(of({ data: [{ id: 'ent-1', legal_name: 'Acme Srl' }] }));
    api.getPeriods.mockReturnValue(of({ data: [period] }));
    api.getFootprint.mockReturnValue(of({ data: footprint }));
    api.autoCalculate.mockReturnValue(of({ data: { created: 2, updated: 0, removed: 0, preserved_verified: 0, skipped: [{ source: 'x', reason: 'y' }], by_source: {} } }));
    api.verifyPeriod.mockReturnValue(of({ data: { ...period, status: 'verified' } }));
    api.getEntries.mockReturnValue(of({ data: [entry], meta: { total: 1 } }));
    api.getSocialGovernance.mockReturnValue(of({ data: null }));
    api.getLibrary.mockReturnValue(of({ data: [] }));
    api.getReports.mockReturnValue(of({ data: [] }));
    configure(api, EsgCockpitComponent);
  });

  it('loads the periods, the first footprint and the standard of the period', () => {
    const fixture = TestBed.createComponent(EsgCockpitComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(api.getFootprint).toHaveBeenCalledWith('per-1');
    expect(component.period()?.name).toBe('FY 2027');
    expect(component.standard()).toBe('EU_CSRD_ESRS');
    expect(component.editable()).toBe(true);
  });

  it('switches Scope 2 between location-based and market-based and recomputes the total and the shares', () => {
    const component = TestBed.createComponent(EsgCockpitComponent).componentInstance;
    component.footprint.set(footprint);

    expect(component.total()).toBe(6);
    expect(component.bars().find((bar) => bar.scope === 2)?.tonnes).toBe(1);

    component.setBasis('market');

    expect(component.basis()).toBe('market');
    expect(component.total()).toBe(8);
    expect(component.bars().find((bar) => bar.scope === 2)?.tonnes).toBe(3);
    expect(component.bars().find((bar) => bar.scope === 2)?.percent).toBe(37.5);
  });

  it('switches the regulatory standard and filters the category table by scope', () => {
    const component = TestBed.createComponent(EsgCockpitComponent).componentInstance;
    component.footprint.set(footprint);

    component.standard.set('CH_CO_964a_TCFD');
    component.toggleScope(3);

    expect(component.standard()).toBe('CH_CO_964a_TCFD');
    expect(component.categoryRows().map((row) => row.ghg_category)).toEqual(['BusinessTravelCat6']);

    component.toggleScope(3);
    expect(component.categoryRows()).toHaveLength(3);
  });

  it('runs the automatic calculation, keeps the summary and reloads the footprint and the ledger', () => {
    const fixture = TestBed.createComponent(EsgCockpitComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const key = component.refreshKey();

    component.autoCalculate();

    expect(api.autoCalculate).toHaveBeenCalledWith('per-1');
    expect(component.summary()?.created).toBe(2);
    expect(component.refreshKey()).toBe(key + 1);
    expect(api.getFootprint).toHaveBeenCalledTimes(2);
  });

  it('verifies the period and reloads it, and shows the API reason when it fails', () => {
    const fixture = TestBed.createComponent(EsgCockpitComponent);
    fixture.detectChanges();

    fixture.componentInstance.verify();
    expect(api.verifyPeriod).toHaveBeenCalledWith('per-1');
    expect(messageSpy.success).toHaveBeenCalledWith('ESG_COCKPIT.VERIFIED_DONE');

    api.verifyPeriod.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { status: ['The reporting period is verified'] } } })));
    fixture.componentInstance.verify();
    expect(messageSpy.error).toHaveBeenCalledWith('The reporting period is verified');
  });

  it('does not offer changes on a period that is no longer open', () => {
    api.getPeriods.mockReturnValue(of({ data: [{ ...period, status: 'published' }] }));
    const fixture = TestBed.createComponent(EsgCockpitComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.editable()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="auto-calculate"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="export"]')).not.toBeNull();
  });

  it('binds every visible text to the seeded dictionary, never to literal text', () => {
    const fixture = TestBed.createComponent(EsgCockpitComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('ESG_COCKPIT.TITLE');
    expect(text).toContain('ESG_COCKPIT.AUTO_CALCULATE');
    expect(text).toContain('ESG_COCKPIT.KPI_TOTAL');
    expect(text).not.toContain('Auto-calculate');
  });
});

describe('CarbonLedgerDrawerComponent', () => {
  const api = { setEntryVerified: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.setEntryVerified.mockReturnValue(of({ data: { ...entry, is_verified: true } }));
    configure(api, CarbonLedgerDrawerComponent);
  });

  it('shows the formula, the source ERP area, the factor reference and the whitelisted audit metadata', () => {
    const fixture = TestBed.createComponent(CarbonLedgerDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.metadataRows().map((row) => row.key)).toEqual(['meter_type', 'guarantee_of_origin']);
    expect(component.metadataRows()[1].value).toBe('ESG_COCKPIT.YES');
    expect(component.sourceRoute()).toBeNull();
    expect(component.fallbackFormula()).toContain('12000.0000 kWh x 0.25900000');
  });

  it('links a fleet entry to its ERP area', () => {
    const fixture = TestBed.createComponent(CarbonLedgerDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('entry', { ...entry, source_document_type: 'fleet_fuel_entry' });
    fixture.detectChanges();

    expect(fixture.componentInstance.sourceRoute()).toBe('/fleet');
  });

  it('toggles the audit verification through the API and emits the updated entry', () => {
    const fixture = TestBed.createComponent(CarbonLedgerDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();
    const emitted: EsgEmissionEntry[] = [];
    fixture.componentInstance.verifiedChange.subscribe((value) => emitted.push(value));

    fixture.componentInstance.toggleVerified(true);

    expect(api.setEntryVerified).toHaveBeenCalledWith('ent-1', true);
    expect(emitted[0].is_verified).toBe(true);
  });
});

describe('SocialGovernanceTabComponent', () => {
  const snapshot: EsgSocialGovernance = {
    id: 'sg-1',
    reporting_period_id: 'per-1',
    snapshot_date: '2027-12-31',
    headcount: 4,
    fte: '3.50',
    female_count: 1,
    male_count: 3,
    other_gender_count: 0,
    gender_pay_gap_unadjusted_percent: '25.00',
    gender_pay_gap_adjusted_percent: null,
    turnover_rate_percent: '5.00',
    training_hours_per_employee: '12.00',
    recordable_injuries: 1,
    hours_worked: '6880.00',
    lost_days: 10,
    ltifr: '145.349',
    severity_rate: '1.453',
    model_231_compliance_score: '80.00',
    whistleblowing_audit_status: 'compliant',
    board_female_percent: null,
    source_summary: null,
    is_manual_override: false,
    override_reason: null,
    verified_at: null,
  };
  const api = { getSocialGovernance: vi.fn(), syncSocialGovernance: vi.fn(), overrideSocialGovernance: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getSocialGovernance.mockReturnValue(of({ data: snapshot }));
    api.syncSocialGovernance.mockReturnValue(of({ data: { ...snapshot, headcount: 5 } }));
    api.overrideSocialGovernance.mockReturnValue(of({ data: { ...snapshot, is_manual_override: true, board_female_percent: '40.00' } }));
    configure(api, SocialGovernanceTabComponent);
  });

  function create() {
    const fixture = TestBed.createComponent(SocialGovernanceTabComponent);
    fixture.componentRef.setInput('periodId', 'per-1');
    fixture.detectChanges();
    return fixture;
  }

  it('loads the latest snapshot and computes the female share', () => {
    const component = create().componentInstance;

    expect(api.getSocialGovernance).toHaveBeenCalledWith('per-1');
    expect(component.snapshot()?.headcount).toBe(4);
    expect(component.femaleShare()).toBe(25);
    expect(component.whistleblowingColor()).toBe('green');
    expect(component.percent(null)).toBe('-');
  });

  it('syncs the HR and compliance data', () => {
    const component = create().componentInstance;
    const changes: number[] = [];
    component.changed.subscribe(() => changes.push(1));

    component.sync();

    expect(api.syncSocialGovernance).toHaveBeenCalledWith('per-1');
    expect(component.snapshot()?.headcount).toBe(5);
    expect(changes).toHaveLength(1);
  });

  it('needs a reason for the manual override and sends only the filled metrics', () => {
    const component = create().componentInstance;

    component.openOverride();
    expect(component.overrideForm.invalid).toBe(true);

    component.overrideForm.patchValue({ reason: 'Board register of the notary', board_female_percent: '40' });
    component.saveOverride();

    const payload = api.overrideSocialGovernance.mock.calls[0][1] as Record<string, unknown>;
    expect(payload['reason']).toBe('Board register of the notary');
    expect(payload['board_female_percent']).toBe('40');
    expect(payload['headcount']).toBe(4);
    expect(component.snapshot()?.is_manual_override).toBe(true);
    expect(component.overrideVisible()).toBe(false);
  });
});

describe('EsgReportExportModalComponent', () => {
  const report: EsgDisclosureReport = {
    id: 'rep-1',
    reporting_period_id: 'per-1',
    standard: 'EU_CSRD_ESRS',
    format: 'XBRL',
    locale: 'en',
    file_name: 'esg-eu_csrd_esrs-2027.xbrl',
    size_bytes: 1200,
    checksum_sha256: 'a'.repeat(64),
    generated_by: null,
    generated_at: '2028-01-10T10:00:00+00:00',
    download_url: '/api/v1/sustainability/reports/rep-1/download',
  };
  const api = { getReports: vi.fn(), generateReport: vi.fn(), downloadReport: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getReports.mockReturnValue(of({ data: [report] }));
    api.generateReport.mockReturnValue(of({ data: report }));
    api.downloadReport.mockReturnValue(of(new Blob(['x'])));
    configure(api, EsgReportExportModalComponent);
    URL.createObjectURL = vi.fn().mockReturnValue('blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  function create(visible = true) {
    const fixture = TestBed.createComponent(EsgReportExportModalComponent);
    fixture.componentRef.setInput('visible', visible);
    fixture.componentRef.setInput('periodId', 'per-1');
    fixture.componentRef.setInput('defaultStandard', 'CH_CO_964a_TCFD');
    fixture.detectChanges();
    return fixture;
  }

  it('starts from the standard of the cockpit and loads the archive when it opens', () => {
    const component = create().componentInstance;

    expect(component.standard()).toBe('CH_CO_964a_TCFD');
    expect(api.getReports).toHaveBeenCalledWith('per-1');
    expect(component.reports()).toHaveLength(1);
  });

  it('generates the selected standard and format, downloads the file and reloads the archive', () => {
    const component = create().componentInstance;
    const generated: EsgDisclosureReport[] = [];
    component.generated.subscribe((value) => generated.push(value));

    component.standard.set('EU_CSRD_ESRS');
    component.setFormat('XBRL');
    component.generate();

    expect(api.generateReport).toHaveBeenCalledWith('per-1', { standard: 'EU_CSRD_ESRS', format: 'XBRL' });
    expect(api.downloadReport).toHaveBeenCalledWith(report);
    expect(generated).toHaveLength(1);
    expect(api.getReports).toHaveBeenCalledTimes(2);
    expect(messageSpy.success).toHaveBeenCalledWith('ESG_COCKPIT.EXPORT_DONE');
  });

  it('ignores a format it does not know and shows the API reason when generation fails', () => {
    const component = create().componentInstance;

    component.setFormat('DOCX');
    expect(component.format()).toBe('PDF');

    api.generateReport.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Unsupported report standard or format.' } })));
    component.generate();
    expect(messageSpy.error).toHaveBeenCalledWith('Unsupported report standard or format.');
    expect(component.generating()).toBe(false);
  });
});
