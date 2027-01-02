import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionsService, TransferPricingApiService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AgreementsComponent } from './agreements.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const dictionary = {
  entities: [
    { tenant_id: 'ch', name: 'Swiss AG', group_id: 'g1' },
    { tenant_id: 'it', name: 'Italy Srl', group_id: 'g1' },
  ],
  contacts: [],
  cost_centers: [{ id: 'cc1', code: 'C1', name: 'Admin' }],
  currencies: ['CHF', 'EUR'],
  defaults: { default_markup_pct: 7 },
};

const agreement = {
  id: 'a1',
  provider_tenant_id: 'ch',
  recipient_tenant_id: 'it',
  recipient_contact_id: null,
  recipient_name: 'Italy Srl',
  contract_code: 'IC-1',
  title: 'Management fees',
  service_category: 'MANAGEMENT_FEES',
  tp_method: 'COST_PLUS',
  markup_percentage: '5.0000',
  allocation_driver: 'CUSTOM_KEY',
  driver_certified_values: { value: 60, certified_by: 'CFO', certified_at: '2026-01-31' },
  shared_cost_center_ids: ['cc1'],
  classification_rules: [
    { match: { cost_center_id: 'cc1' }, classification: 'ELIGIBLE_INDIRECT' },
    { match: {}, classification: 'ELIGIBLE_INDIRECT' },
  ],
  benefit_test_checklist: [
    { key: 'service_actually_rendered', checked: true, evidence_note: 'Minutes' },
  ],
  currency: 'CHF',
  vat_rate: '8.10',
  jurisdiction_axis: 'CH_IT',
  effective_from: '2026-01-01',
  effective_to: null,
  status: 'DRAFT',
  contract_attachment_path: 'contracts/a1.pdf',
};

describe('AgreementsComponent', () => {
  const createApi = () => ({
    getDictionary: vi.fn(() => envelope(dictionary)),
    listAgreements: vi.fn(() =>
      of({
        success: true,
        message: '',
        data: [agreement, { ...agreement, id: 'a2', status: 'ACTIVE' }],
        meta: { current_page: 1, per_page: 20, total: 2, last_page: 1 },
      }),
    ),
    createAgreement: vi.fn(() => envelope(agreement)),
    updateAgreement: vi.fn(() => envelope(agreement)),
    uploadAttachment: vi.fn(() => envelope(agreement)),
    saveBenefitTest: vi.fn(() => envelope(agreement)),
    activateAgreement: vi.fn(() => envelope(agreement)),
  });

  const message = { success: vi.fn(), error: vi.fn() };
  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<AgreementsComponent>;
  let component: AgreementsComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TransferPricingApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
    fixture = TestBed.createComponent(AgreementsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  it('lists the agreements of the registry', () => {
    expect(fixture.nativeElement.textContent).toContain('IC-1');
    expect(component['entities']().length).toBe(2);
    expect(component['formValid']()).toBe(false);
  });

  it('creates an agreement with the default markup and the first entity as provider', async () => {
    component['openNew']();
    await settle(fixture);
    expect(component['form']().markup_percentage).toBe(7);
    expect(component['form']().provider_tenant_id).toBe('ch');

    await component['save']();
    expect(api.createAgreement).not.toHaveBeenCalled();

    component['patch']({
      recipient_tenant_id: 'it',
      contract_code: ' IC-2 ',
      title: ' Services ',
      effective_from: '2026-02-01',
    });
    component['addRule']();
    component['patchRule'](0, { value: ' rent ' });
    component['addRule']();
    component['removeRule'](1);
    component['onFile']({
      target: { files: { item: () => new File(['x'], 'contract.pdf') } },
    } as never);
    await settle(fixture);
    await component['save']();

    expect(api.createAgreement).toHaveBeenCalledWith(
      expect.objectContaining({
        group_id: 'g1',
        contract_code: 'IC-2',
        title: 'Services',
        markup_percentage: '7.0000',
        driver_certified_values: null,
        classification_rules: [{ match: { keyword: 'rent' }, classification: 'ELIGIBLE_INDIRECT' }],
        effective_to: null,
      }),
    );
    expect(api.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(component['drawerOpen']()).toBe(false);
  });

  it('edits an agreement, totals the custom key and verifies the benefit test', async () => {
    component['openEdit'](agreement as never);
    await settle(fixture);

    expect(component['isCustomKey']()).toBe(true);
    expect(component['customSum']()).toBe(120);
    expect(component['customKeyComplete']()).toBe(false);
    expect(component['form']().rules[0]).toEqual({
      field: 'cost_center_id',
      value: 'cc1',
      classification: 'ELIGIBLE_INDIRECT',
    });
    expect(component['allChecked']()).toBe(false);

    component['form']().checklist.forEach((_, index) =>
      component['patchCheck'](index, { checked: true }),
    );
    expect(component['allChecked']()).toBe(true);

    await component['verifyBenefitTest']();
    expect(api.saveBenefitTest).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ verified: true }),
    );
    await component['save']();
    expect(api.updateAgreement).toHaveBeenCalledWith('a1', expect.anything());
    expect(message.success).toHaveBeenCalledTimes(2);
  });

  it('reports the refusals of the server', async () => {
    component['openEdit'](agreement as never);
    api.saveBenefitTest.mockReturnValueOnce(refused());
    await component['verifyBenefitTest']();
    api.updateAgreement.mockReturnValueOnce(refused());
    await component['save']();
    expect(component['drawerOpen']()).toBe(true);

    api.activateAgreement.mockReturnValueOnce(refused());
    await component['run'](component['store'].activate('a1'));
    await component['run'](component['store'].activate('a1'));

    expect(message.error).toHaveBeenCalledTimes(3);
  });

  it('does not verify a benefit test before the agreement exists', async () => {
    component['openNew']();

    await component['verifyBenefitTest']();

    expect(api.saveBenefitTest).not.toHaveBeenCalled();
  });
});
