import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FeeCampaign, FeeCampaignPreviewRow, FeeCampaignSummary, NonProfitApiService } from '@core';
import { AssociationsExtraApiService } from '@core/api/associations-extra-api.service';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../../icons-provider';
import { FeeCampaignWizardComponent } from './fee-campaign-wizard.component';

const preview: FeeCampaignPreviewRow[] = [
  {
    member_id: 'm-1',
    member_name: 'Anna Rossi',
    membership_type: 'Active',
    family_id: 'f-1',
    position: 1,
    base_amount: '100.00',
    discount_percentage: '0.00',
    discount_amount: '0.00',
    final_amount: '100.00',
    status: 'pending',
    waive_reason: null,
  },
  {
    member_id: 'm-2',
    member_name: 'Luca Rossi',
    membership_type: 'Active',
    family_id: 'f-1',
    position: 2,
    base_amount: '100.00',
    discount_percentage: '20.00',
    discount_amount: '20.00',
    final_amount: '80.00',
    status: 'pending',
    waive_reason: null,
  },
  {
    member_id: 'm-3',
    member_name: 'Elena Bianchi',
    membership_type: 'Honorary',
    family_id: null,
    position: null,
    base_amount: '0.00',
    discount_percentage: '0.00',
    discount_amount: '0.00',
    final_amount: '0.00',
    status: 'waived',
    waive_reason: 'honorary',
  },
];

const campaign: FeeCampaign = {
  id: 'c-1',
  fiscal_year: 2027,
  campaign_name: 'Fees 2027',
  billing_date: '2027-03-01',
  due_date: '2027-03-31',
  jurisdiction: 'CH',
  payment_channel: 'swiss_qr_bill',
  include_open_amount_donation_slip: true,
  status: 'completed',
  members_count: 3,
  processed_count: 3,
  generated_invoices_count: 2,
  total_billed_amount: '180.00',
  total_collected_amount: '0.00',
};

const summary: FeeCampaignSummary = {
  campaign,
  items_by_status: { invoiced: 2, waived: 1 },
  progress_percent: 100,
  collection_rate: 0,
};

describe('FeeCampaignWizardComponent', () => {
  let fixture: ComponentFixture<FeeCampaignWizardComponent>;
  let component: FeeCampaignWizardComponent;

  const api = {
    dashboard: vi.fn(),
    previewFeeCampaign: vi.fn(),
    createFeeCampaign: vi.fn(),
    startFeeCampaign: vi.fn(),
    retryFeeCampaign: vi.fn(),
    feeCampaign: vi.fn(),
    feeCampaignItems: vi.fn(),
    downloadFeeNotices: vi.fn(),
    downloadFeeNotice: vi.fn(),
  };
  const catalogs = { listCatalog: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(async () => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.dashboard.mockReturnValue(of({ data: { jurisdiction: 'CH', currency: 'CHF' } }));
    api.previewFeeCampaign.mockReturnValue(
      of({ data: preview, meta: { members: 3, total: '180.00' } }),
    );
    api.createFeeCampaign.mockReturnValue(of({ data: { ...campaign, status: 'draft' } }));
    api.startFeeCampaign.mockReturnValue(of({ data: campaign }));
    api.feeCampaign.mockReturnValue(of({ data: summary }));
    api.feeCampaignItems.mockReturnValue(
      of({
        data: { items: [], totals: { billed: '180.00', collected: '0.00', waived: 1, failed: 0 } },
      }),
    );
    catalogs.listCatalog.mockReturnValue(
      of({
        data: [
          { id: 't-1', name: 'Active' },
          { id: 't-2', code: 'HONORARY' },
        ],
      }),
    );

    await TestBed.configureTestingModule({
      imports: [FeeCampaignWizardComponent],
      providers: [
        provideNzDateFnsAdapter(),
        { provide: NonProfitApiService, useValue: api },
        { provide: AssociationsExtraApiService, useValue: catalogs },
        { provide: NzMessageService, useValue: message },
        provideNzIcons(icons),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeeCampaignWizardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function fill(): void {
    component['form'].patchValue({
      campaign_name: 'Fees 2027',
      billing_date: new Date(2027, 2, 1),
      due_date: new Date(2027, 2, 31),
    });
  }

  it('takes the jurisdiction from the dashboard and offers the Swiss channels with the open-amount slip', () => {
    expect(component['jurisdiction']()).toBe('CH');
    expect(component['currency']()).toBe('CHF');
    expect(component['channels']()).toEqual(['swiss_qr_bill', 'manual']);
    expect(component['form'].controls.payment_channel.value).toBe('swiss_qr_bill');
    expect(component['membershipTypes']().map((type) => type.name)).toEqual(['Active', 'HONORARY']);
  });

  it('does not ask for the preview until the form is valid', () => {
    component['loadPreview']();

    expect(api.previewFeeCampaign).not.toHaveBeenCalled();
    expect(component['step']()).toBe(0);
  });

  it('refuses a due date before the billing date', () => {
    component['form'].patchValue({
      campaign_name: 'Fees',
      billing_date: new Date(2027, 2, 31),
      due_date: new Date(2027, 2, 1),
    });

    component['loadPreview']();

    expect(api.previewFeeCampaign).not.toHaveBeenCalled();
    expect(component['form'].controls.due_date.hasError('afterBilling')).toBe(true);
  });

  it('shows the fee of every member with the household discount and the waived members', () => {
    fill();
    component['loadPreview']();

    expect(api.previewFeeCampaign).toHaveBeenCalledWith({
      fiscal_year: new Date().getFullYear(),
      due_date: '2027-03-31',
      membership_type_ids: [],
    });
    expect(component['step']()).toBe(1);
    expect(component['payingCount']()).toBe(2);
    expect(component['waivedCount']()).toBe(1);
    expect(component['previewTotal']()).toBe('180.00');
    expect(component['hasDiscount'](preview[1])).toBe(true);
    expect(component['hasDiscount'](preview[0])).toBe(false);
  });

  it('creates and starts the campaign, then reads its progress and items', async () => {
    fill();
    component['form'].patchValue({ include_open_amount_donation_slip: true });
    component['loadPreview']();

    component['run']();

    expect(api.createFeeCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        campaign_name: 'Fees 2027',
        billing_date: '2027-03-01',
        due_date: '2027-03-31',
        payment_channel: 'swiss_qr_bill',
        include_open_amount_donation_slip: true,
      }),
    );
    expect(api.startFeeCampaign).toHaveBeenCalledWith('c-1');
    expect(component['step']()).toBe(2);
    await vi.waitFor(() => expect(api.feeCampaign).toHaveBeenCalledWith('c-1'));
    expect(component['summary']()?.progress_percent).toBe(100);
    expect(component['finished']()).toBe(true);
  });

  it('never asks for the open-amount slip outside Switzerland', () => {
    component['jurisdiction'].set('IT');
    fill();
    component['form'].patchValue({
      include_open_amount_donation_slip: true,
      payment_channel: 'sepa_sdd',
    });
    component['loadPreview']();

    component['run']();

    expect(api.createFeeCampaign).toHaveBeenCalledWith(
      expect.objectContaining({
        include_open_amount_donation_slip: false,
        payment_channel: 'sepa_sdd',
      }),
    );
  });

  it('retries the failed fees of a campaign', () => {
    api.retryFeeCampaign.mockReturnValue(of({ data: campaign }));
    component['campaign'].set(campaign);

    component['retry']();

    expect(api.retryFeeCampaign).toHaveBeenCalledWith('c-1');
  });

  it('downloads the notices of the campaign and of one member', () => {
    const blob = new Blob(['pdf']);
    api.downloadFeeNotices.mockReturnValue(of(blob));
    api.downloadFeeNotice.mockReturnValue(of(blob));
    component['campaign'].set(campaign);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    component['downloadAll']();
    component['downloadOne']({
      id: 'i-1',
      member_id: 'm-1',
      member_name: 'Anna',
      base_amount: '100.00',
      discount_amount: '0.00',
      final_amount: '100.00',
      payment_channel: 'swiss_qr_bill',
      status: 'invoiced',
      waive_reason: null,
      failure_reason: null,
    });

    expect(api.downloadFeeNotices).toHaveBeenCalledWith('c-1');
    expect(api.downloadFeeNotice).toHaveBeenCalledWith('c-1', 'i-1');
    expect(click).toHaveBeenCalledTimes(2);
  });
});
