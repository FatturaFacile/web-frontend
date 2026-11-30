import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MspContractPayload } from '../models';
import { MspApiService } from './msp-api.service';

describe('MspApiService', () => {
  let service: MspApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/msp`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MspApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MspApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const contractPayload: MspContractPayload = {
    customer_id: 'cust-1',
    name: 'Support',
    starts_on: '2028-01-01',
    ends_on: null,
    purchased_hours: 100,
    min_hours_threshold: 10,
    increment_minutes: 15,
    grace_minutes: 5,
    multiplier_mode: 'highest',
    band_multipliers: { business: 1, after_hours: 1.5, weekend: 2, holiday: 2 },
    priority_multipliers: { P1: 1.5, P2: 1.25, P3: 1, P4: 1 },
    business_hours: { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' },
    timezone: 'Europe/Rome',
    holiday_country: 'IT',
    holiday_region: null,
    sla_policy_matrix_id: null,
    rollover_policy: 'none',
    rollover_cap_hours: null,
    auto_renewal_proposal: false,
    renewal_pack_hours: 50,
    renewal_hourly_rate: 80,
    renewal_tax_rate: 22,
    monthly_fee: 0,
    hourly_rate: 90,
    currency: 'EUR',
    service_contract_id: null,
    notes: null,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    [
      'getKpiHistory',
      'GET',
      'kpis/history',
      () => service.getKpiHistory('2028-01-01', '2028-06-30'),
    ],
    ['takeKpiSnapshot', 'POST', 'kpis/snapshot', () => service.takeKpiSnapshot()],
    ['listContracts', 'GET', 'contracts', () => service.listContracts({ status: 'active' })],
    ['getContract', 'GET', 'contracts/c1', () => service.getContract('c1')],
    ['createContract', 'POST', 'contracts', () => service.saveContract(contractPayload)],
    ['updateContract', 'PUT', 'contracts/c1', () => service.saveContract(contractPayload, 'c1')],
    ['deleteContract', 'DELETE', 'contracts/c1', () => service.deleteContract('c1')],
    ['activateContract', 'POST', 'contracts/c1/activate', () => service.activateContract('c1')],
    ['cancelContract', 'POST', 'contracts/c1/cancel', () => service.cancelContract('c1', 'why')],
    [
      'renewContract',
      'POST',
      'contracts/c1/renew',
      () => service.renewContract('c1', { starts_on: '2029-01-01', purchased_hours: 80 }),
    ],
    [
      'listLedger',
      'GET',
      'contracts/c1/ledger',
      () => service.listLedger('c1', { kind: 'top_up' }),
    ],
    [
      'createAdjustment',
      'POST',
      'contracts/c1/adjustments',
      () => service.createAdjustment('c1', { direction: 'debit', hours: 2, reason: 'fix' }),
    ],
    ['createTopUp', 'POST', 'contracts/c1/top-ups', () => service.createTopUp('c1', { hours: 10 })],
    [
      'reverseDeduction',
      'POST',
      'deductions/d1/reverse',
      () => service.reverseDeduction('d1', 'oops'),
    ],
    [
      'previewContractDeduction',
      'GET',
      'contracts/c1/deduction-preview',
      () => service.previewContractDeduction('c1', { minutes: 45, priority: 'P2' }),
    ],
    [
      'getRenewalPreview',
      'GET',
      'contracts/c1/renewal-preview',
      () => service.getRenewalPreview('c1'),
    ],
    [
      'createRenewalProposal',
      'POST',
      'contracts/c1/renewal-proposals',
      () => service.createRenewalProposal('c1'),
    ],
    ['listRenewalProposals', 'GET', 'renewal-proposals', () => service.listRenewalProposals('c1')],
    ['listSlaMatrices', 'GET', 'sla-matrices', () => service.listSlaMatrices()],
    ['deleteSlaMatrix', 'DELETE', 'sla-matrices/m1', () => service.deleteSlaMatrix('m1')],
    ['listSlaTickets', 'GET', 'sla/tickets', () => service.listSlaTickets({ phase: 'paused' })],
    ['getSlaByTicket', 'GET', 'sla/tickets/by-ticket/t1', () => service.getSlaByTicket('t1')],
    ['scanSla', 'POST', 'sla/scan', () => service.scanSla()],
    ['listSlaCredits', 'GET', 'sla/credits', () => service.listSlaCredits('c1')],
    [
      'computeSlaCredit',
      'POST',
      'sla/credits/compute',
      () =>
        service.computeSlaCredit({
          contract_id: 'c1',
          period_start: '2028-06-01',
          period_end: '2028-06-30',
        }),
    ],
    ['applySlaCredit', 'POST', 'sla/credits/k1/apply', () => service.applySlaCredit('k1')],
    ['waiveSlaCredit', 'POST', 'sla/credits/k1/waive', () => service.waiveSlaCredit('k1')],
    [
      'listSubscriptions',
      'GET',
      'cloud-subscriptions',
      () => service.listSubscriptions({ vendor: 'backup' }),
    ],
    ['getSubscription', 'GET', 'cloud-subscriptions/s1', () => service.getSubscription('s1')],
    [
      'cancelSubscription',
      'POST',
      'cloud-subscriptions/s1/cancel',
      () => service.cancelSubscription('s1'),
    ],
    [
      'listSeatEventsOf',
      'GET',
      'cloud-subscriptions/s1/seat-events',
      () => service.listSeatEventsOf('s1'),
    ],
    [
      'changeSeats',
      'POST',
      'cloud-subscriptions/s1/seat-changes',
      () => service.changeSeats('s1', { new_quantity: 12, effective_date: '2028-06-10' }),
    ],
    [
      'listSeatEvents',
      'GET',
      'seat-events',
      () => service.listSeatEvents({ status: 'pending_approval' }),
    ],
    ['approveSeatEvent', 'POST', 'seat-events/e1/approve', () => service.approveSeatEvent('e1')],
    ['rejectSeatEvent', 'POST', 'seat-events/e1/reject', () => service.rejectSeatEvent('e1')],
    ['listPendingBilling', 'GET', 'billing/pending-lines', () => service.listPendingBilling()],
    ['generateRecurring', 'POST', 'billing/generate-recurring', () => service.generateRecurring()],
    [
      'createDraftInvoice',
      'POST',
      'billing/invoices',
      () => service.createDraftInvoice({ customer_id: 'cust-1' }),
    ],
    [
      'listDistributorInvoices',
      'GET',
      'distributor-invoices',
      () => service.listDistributorInvoices(),
    ],
    [
      'getDistributorInvoice',
      'GET',
      'distributor-invoices/i1',
      () => service.getDistributorInvoice('i1'),
    ],
    [
      'deleteDistributorInvoice',
      'DELETE',
      'distributor-invoices/i1',
      () => service.deleteDistributorInvoice('i1'),
    ],
    [
      'mapDistributorLine',
      'PUT',
      'distributor-lines/l1',
      () => service.mapDistributorLine('l1', { customer_id: 'cust-1' }),
    ],
    [
      'listReconciliationRuns',
      'GET',
      'reconciliation/runs',
      () => service.listReconciliationRuns(),
    ],
    [
      'getReconciliationRun',
      'GET',
      'reconciliation/runs/r1',
      () => service.getReconciliationRun('r1'),
    ],
    [
      'runReconciliation',
      'POST',
      'reconciliation/runs',
      () => service.runReconciliation({ distributor_invoice_id: 'i1', min_margin_percent: 15 }),
    ],
    [
      'fixFinding',
      'POST',
      'reconciliation/findings/f1/fix',
      () => service.fixFinding('f1', { action: 'add_seats' }),
    ],
    ['listAssets', 'GET', 'assets', () => service.listAssets({ asset_type: 'server' })],
    ['listExpiringAssets', 'GET', 'assets/expiring', () => service.listExpiringAssets(30)],
    ['getAsset', 'GET', 'assets/a1', () => service.getAsset('a1')],
    ['deleteAsset', 'DELETE', 'assets/a1', () => service.deleteAsset('a1')],
    [
      'transitionAsset',
      'POST',
      'assets/a1/transition',
      () => service.transitionAsset('a1', 'retired'),
    ],
    [
      'linkAsset',
      'POST',
      'assets/a1/links',
      () => service.linkAsset('a1', { type: 'ticket', id: 't1' }),
    ],
    [
      'unlinkAsset',
      'DELETE',
      'assets/a1/links/contract/c1',
      () => service.unlinkAsset('a1', 'contract', 'c1'),
    ],
    ['listReleaseNotes', 'GET', 'release-notes', () => service.listReleaseNotes('draft')],
    ['deleteReleaseNote', 'DELETE', 'release-notes/n1', () => service.deleteReleaseNote('n1')],
    [
      'publishReleaseNote',
      'POST',
      'release-notes/n1/publish',
      () => service.publishReleaseNote('n1'),
    ],
    ['getTicketOverview', 'GET', 'tickets/t1', () => service.getTicketOverview('t1')],
    [
      'previewTicketDeduction',
      'GET',
      'tickets/t1/deduction-preview',
      () => service.previewTicketDeduction('t1', 30),
    ],
    [
      'setTicketAssets',
      'PUT',
      'tickets/t1/assets',
      () => service.setTicketAssets('t1', { asset_ids: ['a1'] }),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({});
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service
      .listContracts({ status: 'active', customer_id: null, search: '', page: 2, per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/contracts`);
    expect(request.request.params.get('status')).toBe('active');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('customer_id')).toBe(false);
    expect(request.request.params.has('search')).toBe(false);
    request.flush({});
  });

  it('asks for the deduction preview with the minutes, the date and the priority', () => {
    service
      .previewContractDeduction('c1', { minutes: 90, at: '2028-06-03T20:00:00Z', priority: 'P1' })
      .subscribe();

    const request = httpTesting.expectOne(
      (req) => req.url === `${base}/contracts/c1/deduction-preview`,
    );
    expect(request.request.params.get('minutes')).toBe('90');
    expect(request.request.params.get('at')).toBe('2028-06-03T20:00:00Z');
    expect(request.request.params.get('priority')).toBe('P1');
    request.flush({});
  });

  it('asks for the ticket preview with the minutes and no priority when the ticket has none', () => {
    service.previewTicketDeduction('t1', 45, null).subscribe();

    const request = httpTesting.expectOne(
      (req) => req.url === `${base}/tickets/t1/deduction-preview`,
    );
    expect(request.request.params.get('minutes')).toBe('45');
    expect(request.request.params.has('priority')).toBe(false);
    request.flush({});
  });

  it('asks for the pro-rata preview with the new quantity and the effective date', () => {
    service.previewSeatChange('s1', { new_quantity: 15, effective_date: '2028-06-11' }).subscribe();

    const request = httpTesting.expectOne(
      (req) => req.url === `${base}/cloud-subscriptions/s1/seat-preview`,
    );
    expect(request.request.params.get('new_quantity')).toBe('15');
    expect(request.request.params.get('effective_date')).toBe('2028-06-11');
    request.flush({});
  });

  it('sends the documented bodies of the writes', () => {
    service
      .createAdjustment('c1', { direction: 'credit', hours: 1.5, reason: 'goodwill' })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/contracts/c1/adjustments`).request.body).toEqual({
      direction: 'credit',
      hours: 1.5,
      reason: 'goodwill',
    });

    service.reverseDeduction('d1', 'wrong ticket').subscribe();
    expect(httpTesting.expectOne(`${base}/deductions/d1/reverse`).request.body).toEqual({
      reason: 'wrong ticket',
    });

    service
      .renewContract('c1', { starts_on: '2029-01-01', purchased_hours: 80, name: 'Next year' })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/contracts/c1/renew`).request.body).toEqual({
      starts_on: '2029-01-01',
      purchased_hours: 80,
      name: 'Next year',
    });

    service.setTicketAssets('t1', { asset_ids: ['a1', 'a2'] }).subscribe();
    expect(httpTesting.expectOne(`${base}/tickets/t1/assets`).request.body).toEqual({
      asset_ids: ['a1', 'a2'],
    });

    service.fixFinding('f1', { action: 'create_subscription', unit_price: 12 }).subscribe();
    expect(httpTesting.expectOne(`${base}/reconciliation/findings/f1/fix`).request.body).toEqual({
      action: 'create_subscription',
      unit_price: 12,
    });

    service.generateRecurring('2028-07-01').subscribe();
    expect(httpTesting.expectOne(`${base}/billing/generate-recurring`).request.body).toEqual({
      as_of: '2028-07-01',
    });
  });
});
