import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HANDLED_ERROR_STATUSES } from '../interceptors/error.interceptor';
import { ShelfLifeConfirmOutcome } from '../models/shelf-life.models';
import { ShelfLifeApiService } from './shelf-life-api.service';

describe('ShelfLifeApiService', () => {
  let service: ShelfLifeApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ShelfLifeApiService],
    });
    service = TestBed.inject(ShelfLifeApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the dashboard with the filters as query parameters', () => {
    service
      .getDashboard({ traffic_light: 'red', warehouse_id: 'w-1', search: 'milk', page: 2, per_page: 20 })
      .subscribe((result) => {
        expect(result.kpis.buckets.red.lots).toBe(3);
        expect(result.data).toEqual([]);
      });

    const req = http.expectOne((r) => r.url.endsWith('/inventory/shelf-life/dashboard'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('traffic_light')).toBe('red');
    expect(req.request.params.get('warehouse_id')).toBe('w-1');
    expect(req.request.params.get('search')).toBe('milk');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({
      kpis: {
        buckets: {
          green: { lots: 1, quantity: '1', value: '1' },
          yellow: { lots: 1, quantity: '1', value: '1' },
          red: { lots: 3, quantity: '1', value: '1' },
          black: { lots: 0, quantity: '0', value: '0' },
        },
        expiring_soon_value: '1',
        quarantine_value: '0',
        total_value: '3',
        as_of: '2027-01-01',
      },
      data: [],
      meta: { current_page: 2, last_page: 2, per_page: 20, total: 21 },
    });
  });

  it('moves a lot to quarantine with its stock and handles the 403 itself', () => {
    service.quarantineLot('lot-1', 'Recall').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/inventory/lots/lot-1/quarantine'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      reason: 'Recall',
      compliance_status: 'quarantine',
      move_stock: true,
    });
    expect(req.request.context.get(HANDLED_ERROR_STATUSES)).toEqual([403]);
    req.flush({});
  });

  it('runs the quarantine sweep, optionally as of a date', () => {
    service.runQuarantineCheck('2027-02-01').subscribe((result) => expect(result.lots).toBe(2));

    const req = http.expectOne((r) => r.url.endsWith('/inventory/shelf-life/run-quarantine-check'));
    expect(req.request.body).toEqual({ as_of_date: '2027-02-01' });
    req.flush({ lots: 2, quantity_moved: '10', reservations_released: 1, pick_lines_released: 0 });
  });

  it('lists, creates, updates and deletes customer rules', () => {
    service.listRules({ customer_id: 'c-1', is_active: true }).subscribe();
    const list = http.expectOne((r) => r.url.endsWith('/sales/shelf-life-rules'));
    expect(list.request.params.get('customer_id')).toBe('c-1');
    expect(list.request.params.get('is_active')).toBe('1');
    list.flush({ data: [] });

    const payload = {
      customer_id: 'c-1',
      sales_channel: null,
      stock_item_id: null,
      stock_item_category_id: null,
      min_residual_days: 60,
      min_residual_percent: null,
      enforcement_mode: 'hard_block' as const,
      reference_date_type: 'shipment_date' as const,
      priority: 0,
      is_active: true,
      notes: null,
    };
    service.saveRule(payload).subscribe();
    const create = http.expectOne((r) => r.url.endsWith('/sales/shelf-life-rules'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({});

    service.saveRule(payload, 'r-1').subscribe();
    const update = http.expectOne((r) => r.url.endsWith('/sales/shelf-life-rules/r-1'));
    expect(update.request.method).toBe('PUT');
    update.flush({});

    service.deleteRule('r-1').subscribe();
    const remove = http.expectOne((r) => r.url.endsWith('/sales/shelf-life-rules/r-1'));
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('posts the allocation request to the FEFO endpoint', () => {
    service.allocate({ warehouse_id: 'w-1', mode: 'simulate', items: [{ stock_item_id: 'i-1', quantity: 5 }] }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/warehouse/picking/allocate-fefo'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body.mode).toBe('simulate');
    req.flush({ mode: 'simulate', warehouse_id: 'w-1', warnings: [], items: [] });
  });

  it('unwraps a pick list whether or not it is wrapped in data', () => {
    const results: string[] = [];
    service.getPickList('p-1').subscribe((list) => results.push(list.pick_list_number));
    http.expectOne((r) => r.url.endsWith('/inventory/pick-lists/p-1')).flush({ id: 'p-1', pick_list_number: 'PL-1' });
    service.getPickList('p-2').subscribe((list) => results.push(list.pick_list_number));
    http
      .expectOne((r) => r.url.endsWith('/inventory/pick-lists/p-2'))
      .flush({ data: { id: 'p-2', pick_list_number: 'PL-2' } });
    expect(results).toEqual(['PL-1', 'PL-2']);
  });

  describe('confirmPick', () => {
    const url = (r: { url: string }) => r.url.endsWith('/warehouse/picking/pl-1/lines/line-1/confirm');

    function confirm(body = { quantity: 5 }): ShelfLifeConfirmOutcome[] {
      const outcomes: ShelfLifeConfirmOutcome[] = [];
      service.confirmPick('pl-1', 'line-1', body).subscribe((outcome) => outcomes.push(outcome));
      return outcomes;
    }

    it('answers the confirmed line and flags a confirmation that carried an override', () => {
      const outcomes: ShelfLifeConfirmOutcome[] = [];
      service
        .confirmPick('pl-1', 'line-1', {
          quantity: 5,
          override: { reason_code: 'customer_agreement', justification_notes: 'Agreed' },
        })
        .subscribe((outcome) => outcomes.push(outcome));

      const req = http.expectOne(url);
      expect(req.request.context.get(HANDLED_ERROR_STATUSES)).toEqual([403, 409]);
      req.flush({ id: 'line-1', status: 'picked' });

      expect(outcomes).toHaveLength(1);
      expect(outcomes[0]).toMatchObject({ kind: 'confirmed', withOverride: true });
    });

    it('turns a 422 hard block into an outcome with its violations', () => {
      const outcomes = confirm();
      http.expectOne(url).flush(
        {
          code: 'shelf_life.hard_block',
          severity: 'hard_block',
          requires_override: true,
          violations: [{ type: 'shelf_life', failed_on: 'days' }],
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      );

      expect(outcomes[0].kind).toBe('hard_block');
      expect(outcomes[0]).toMatchObject({ problem: { violations: [{ type: 'shelf_life' }] } });
    });

    it('turns a 409 into the confirmation-required outcome', () => {
      const outcomes = confirm();
      http.expectOne(url).flush(
        { code: 'shelf_life.confirmation_required', severity: 'warn_with_override', requires_override: true },
        { status: 409, statusText: 'Conflict' },
      );
      expect(outcomes[0].kind).toBe('confirmation_required');
    });

    it('turns a 403 into the not-authorized outcome', () => {
      const outcomes = confirm();
      http
        .expectOne(url)
        .flush({ code: 'shelf_life.override_not_authorized' }, { status: 403, statusText: 'Forbidden' });
      expect(outcomes[0].kind).toBe('not_authorized');
    });

    it('keeps the field errors of an ordinary 422 and rethrows other failures', () => {
      const outcomes = confirm();
      http
        .expectOne(url)
        .flush({ errors: { quantity: ['Required'] } }, { status: 422, statusText: 'Unprocessable Entity' });
      expect(outcomes[0]).toEqual({ kind: 'invalid', errors: { quantity: ['Required'] } });

      let failed: unknown = null;
      service.confirmPick('pl-1', 'line-1', { quantity: 1 }).subscribe({ error: (e: unknown) => (failed = e) });
      http.expectOne(url).flush({}, { status: 500, statusText: 'Server Error' });
      expect(failed).not.toBeNull();
    });
  });

  it('lists the override log with its filters', () => {
    service
      .listOverrideLogs({ from: '2027-01-01', to: '2027-01-31', violation_type: 'fefo_sequence' })
      .subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/inventory/shelf-life/override-logs'));
    expect(req.request.params.get('from')).toBe('2027-01-01');
    expect(req.request.params.get('violation_type')).toBe('fefo_sequence');
    req.flush({ data: [] });
  });
});
