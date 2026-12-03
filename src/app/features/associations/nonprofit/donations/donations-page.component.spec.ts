import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NonProfitApiService } from '@core';
import { AssociationsExtraApiService } from '@core/api/associations-extra-api.service';
import { ResourceApiService } from '@core/api/resource-api.service';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../../icons-provider';
import { isCashNotDeductible, NonProfitDonationsPageComponent } from './donations-page.component';

describe('isCashNotDeductible', () => {
  it('is true only for cash money gifts in Italy', () => {
    expect(isCashNotDeductible('IT', 'cash', 'money')).toBe(true);
    expect(isCashNotDeductible('IT', 'bank_transfer', 'money')).toBe(false);
    expect(isCashNotDeductible('IT', 'cash', 'in_kind')).toBe(false);
    expect(isCashNotDeductible('CH', 'cash', 'money')).toBe(false);
    expect(isCashNotDeductible('IT', null, 'money')).toBe(false);
  });
});

describe('NonProfitDonationsPageComponent', () => {
  let fixture: ComponentFixture<NonProfitDonationsPageComponent>;
  let component: NonProfitDonationsPageComponent;

  const resources = { list: vi.fn(), request: vi.fn() };
  const nonprofit = { dashboard: vi.fn() };
  const catalogs = { listCatalog: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(async () => {
    resources.list.mockReset().mockImplementation((path: string) =>
      of({
        rows:
          path === '/associations/donations'
            ? [
                {
                  id: 'd-1',
                  donor_id: 'dn-1',
                  amount: '80.00',
                  received_on: '2027-02-01',
                  payment_channel: 'cash',
                  is_tax_deductible: false,
                  non_deductible_reason: 'cash_not_traceable_art_83',
                },
              ]
            : [{ id: 'f-1', code: 'ROOF', name: 'Roof' }],
        total: 1,
        raw: {},
      }),
    );
    resources.request.mockReset().mockReturnValue(of({}));
    nonprofit.dashboard
      .mockReset()
      .mockReturnValue(of({ data: { jurisdiction: 'IT', currency: 'EUR' } }));
    catalogs.listCatalog
      .mockReset()
      .mockReturnValue(of({ data: [{ id: 'dn-1', name: 'Anna Rossi' }] }));
    message.success.mockReset();
    message.error.mockReset();

    await TestBed.configureTestingModule({
      imports: [NonProfitDonationsPageComponent],
      providers: [
        { provide: ResourceApiService, useValue: resources },
        { provide: NonProfitApiService, useValue: nonprofit },
        { provide: AssociationsExtraApiService, useValue: catalogs },
        { provide: NzMessageService, useValue: message },
        provideNzIcons(icons),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NonProfitDonationsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the donations with the donor, the fund and the tax treatment', () => {
    expect(component['rows']().length).toBe(1);
    expect(component['donorName']('dn-1')).toBe('Anna Rossi');
    expect(component['fundName']('f-1')).toBe('ROOF Roof');
    expect(component['reasonKey'](component['rows']()[0])).toBe(
      'NONPROFIT.REASON.cash_not_traceable_art_83',
    );
    expect(component['channelKey'](component['rows']()[0])).toBe('NONPROFIT.DONATION_CHANNEL.cash');
  });

  it('shows the non-deductible warning as soon as cash is chosen in an Italian body', () => {
    component['form'].patchValue({ kind: 'money', payment_channel: 'bank_transfer' });
    expect(component['cashWarning']()).toBe(false);

    component['form'].patchValue({ payment_channel: 'cash' });
    expect(component['cashWarning']()).toBe(true);

    component['form'].patchValue({ kind: 'in_kind' });
    expect(component['cashWarning']()).toBe(false);
  });

  it('does not warn about cash in a Swiss body', () => {
    component['jurisdiction'].set('CH');
    component['form'].patchValue({ payment_channel: 'cash' });

    expect(component['cashWarning']()).toBe(false);
  });

  it('records a money donation with its channel and fund', () => {
    component['open']();
    component['form'].patchValue({
      donor_id: 'dn-1',
      amount: '120.50',
      received_on: new Date(2027, 1, 3),
      payment_channel: 'twint',
      fund_project_id: 'f-1',
      purpose: 'Roof',
    });

    component['save']();

    expect(resources.request).toHaveBeenCalledWith('POST', '/associations/donations', {
      kind: 'money',
      amount: '120.50',
      received_on: '2027-02-03',
      donor_id: 'dn-1',
      fund_project_id: 'f-1',
      purpose: 'Roof',
      payment_channel: 'twint',
    });
    expect(message.success).toHaveBeenCalled();
    expect(component['visible']()).toBe(false);
  });

  it('records a gift in kind with its description instead of a channel', () => {
    component['open']();
    component['form'].patchValue({
      kind: 'in_kind',
      amount: '60.00',
      in_kind_description: 'Tables',
      received_on: new Date(2027, 1, 3),
    });

    component['save']();

    const body = resources.request.mock.calls.at(-1)?.[2] as Record<string, unknown>;
    expect(body['in_kind_description']).toBe('Tables');
    expect(body['payment_channel']).toBeUndefined();
  });

  it('refuses an amount with more than two decimals', () => {
    component['open']();
    component['form'].patchValue({ amount: '10.999' });

    component['save']();

    expect(component['form'].controls.amount.invalid).toBe(true);
    expect(resources.request).not.toHaveBeenCalledWith(
      'POST',
      '/associations/donations',
      expect.anything(),
    );
  });

  it('issues the receipt of a donation', () => {
    component['issueReceipt'](component['rows']()[0]);

    expect(resources.request).toHaveBeenCalledWith('POST', '/associations/donations/d-1/receipt');
    expect(message.success).toHaveBeenCalled();
  });
});
