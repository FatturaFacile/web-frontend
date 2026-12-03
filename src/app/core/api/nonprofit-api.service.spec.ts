import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEE_CHANNELS, isFeeCampaignRunning } from '../models/nonprofit.model';
import { NonProfitApiService } from './nonprofit-api.service';

describe('NonProfitApiService', () => {
  let service: NonProfitApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/associations/nonprofit`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [NonProfitApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NonProfitApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the dashboard and the fund balances of a year', () => {
    service.dashboard(2027).subscribe();
    const dashboard = http.expectOne((req) => req.url === `${base}/dashboard`);
    expect(dashboard.request.method).toBe('GET');
    expect(dashboard.request.params.get('year')).toBe('2027');
    dashboard.flush({ data: {} });

    service.fundBalances(2027).subscribe();
    const balances = http.expectOne((req) => req.url === `${base}/fund-balances`);
    expect(balances.request.params.get('year')).toBe('2027');
    balances.flush({ data: { funds: [], totals: {} } });
  });

  it('previews, creates and starts a fee campaign', () => {
    service.previewFeeCampaign({ fiscal_year: 2027, due_date: '2027-03-31' }).subscribe();
    const preview = http.expectOne(`${base}/fee-campaigns/preview`);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual({ fiscal_year: 2027, due_date: '2027-03-31' });
    preview.flush({ data: [], meta: { members: 0, total: '0.00' } });

    const payload = {
      fiscal_year: 2027,
      due_date: '2027-03-31',
      campaign_name: 'Fees',
      billing_date: '2027-03-01',
      payment_channel: 'swiss_qr_bill' as const,
      include_open_amount_donation_slip: true,
    };
    service.createFeeCampaign(payload).subscribe();
    const created = http.expectOne(`${base}/fee-campaigns`);
    expect(created.request.method).toBe('POST');
    expect(created.request.body).toEqual(payload);
    created.flush({ data: { id: 'c-1' } });

    service.startFeeCampaign('c-1').subscribe();
    const started = http.expectOne(`${base}/fee-campaigns/c-1/start`);
    expect(started.request.method).toBe('POST');
    started.flush({ data: { id: 'c-1' } });

    service.retryFeeCampaign('c-1').subscribe();
    http.expectOne(`${base}/fee-campaigns/c-1/retry`).flush({ data: { id: 'c-1' } });
  });

  it('reads the progress and the items of a campaign', () => {
    service.feeCampaign('c-1').subscribe();
    expect(http.expectOne(`${base}/fee-campaigns/c-1`).request.method).toBe('GET');

    service.feeCampaignItems('c-1').subscribe();
    expect(http.expectOne(`${base}/fee-campaigns/c-1/items`).request.method).toBe('GET');
  });

  it('downloads the notices as blobs', () => {
    service.downloadFeeNotices('c-1').subscribe((blob) => expect(blob.size).toBe(3));
    const all = http.expectOne(`${base}/fee-campaigns/c-1/notices`);
    expect(all.request.responseType).toBe('blob');
    all.flush(new Blob(['pdf']));

    service.downloadFeeNotice('c-1', 'i-1').subscribe();
    const one = http.expectOne(`${base}/fee-campaigns/c-1/items/i-1/notice`);
    expect(one.request.responseType).toBe('blob');
    one.flush(new Blob(['pdf']));
  });
});

describe('non-profit model helpers', () => {
  it('offers the QR-bill only to Switzerland and the Italian channels only to Italy', () => {
    expect(FEE_CHANNELS.CH).toContain('swiss_qr_bill');
    expect(FEE_CHANNELS.IT).not.toContain('swiss_qr_bill');
    expect(FEE_CHANNELS.IT).toEqual(expect.arrayContaining(['sepa_sdd', 'fattura_pa', 'stripe']));
  });

  it('knows when a campaign is still running on the queue', () => {
    expect(isFeeCampaignRunning('processing')).toBe(true);
    expect(isFeeCampaignRunning('completed')).toBe(false);
    expect(isFeeCampaignRunning('partially_failed')).toBe(false);
  });
});
