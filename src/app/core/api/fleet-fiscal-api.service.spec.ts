import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { FleetFiscalApiService } from './fleet-fiscal-api.service';

describe('FleetFiscalApiService', () => {
  let service: FleetFiscalApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/fleet`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FleetFiscalApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists vehicles with only the filters that are set', () => {
    service
      .getVehicles({ status: 'active', powertrain_type: 'bev', search: undefined })
      .subscribe();

    const req = http.expectOne((r) => r.url === `${base}/vehicles`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('status')).toBe('active');
    expect(req.request.params.get('powertrain_type')).toBe('bev');
    expect(req.request.params.has('search')).toBe(false);
    req.flush({ data: [] });
  });

  it('assigns a vehicle', () => {
    service
      .assignVehicle('veh-1', { employee_id: 'emp-1', effective_date: '2026-03-01' } as never)
      .subscribe();

    const req = http.expectOne(`${base}/vehicles/veh-1/assign`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ employee_id: 'emp-1' });
    req.flush({ data: {} });
  });

  it('previews the fiscal outcome', () => {
    service
      .previewFiscal({ fiscal_jurisdiction: 'IT', powertrain_type: 'bev' } as never)
      .subscribe();

    const req = http.expectOne(`${base}/fiscal/preview`);
    expect(req.request.method).toBe('POST');
    req.flush({ data: {} });
  });

  it('loads the upcoming compliance deadlines of a vehicle', () => {
    service.getUpcoming('veh-1').subscribe();

    const req = http.expectOne((r) => r.url === `${base}/compliance/upcoming`);
    expect(req.request.params.get('vehicle_id')).toBe('veh-1');
    req.flush({ data: {} });
  });

  it('completes a deadline with optional notes', () => {
    service.completeDeadline('dl-1').subscribe();
    const first = http.expectOne(`${base}/deadlines/dl-1/complete`);
    expect(first.request.body).toEqual({});
    first.flush({ data: {} });

    service.completeDeadline('dl-2', 'Paid online').subscribe();
    const second = http.expectOne(`${base}/deadlines/dl-2/complete`);
    expect(second.request.body).toEqual({ notes: 'Paid online' });
    second.flush({ data: {} });
  });

  it('links an invoice to an expense', () => {
    service.linkExpenseInvoice('exp-1', 'inv-1', true).subscribe();

    const req = http.expectOne(`${base}/expenses/exp-1/link-invoice`);
    expect(req.request.body).toEqual({ vendor_invoice_id: 'inv-1', use_invoice_amounts: true });
    req.flush({ data: {} });
  });

  it('imports a CSV as multipart form data with the mapping and the dry-run flag', () => {
    const file = new File(['a;b'], 'fuel.csv', { type: 'text/csv' });
    service
      .importExpenses({
        file,
        provider: 'q8',
        dry_run: true,
        default_vat_rate: '22',
        column_mapping: { date: 'Data', plate: 'Targa', vat: undefined },
      } as never)
      .subscribe();

    const req = http.expectOne(`${base}/expenses/import`);
    const body = req.request.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('provider')).toBe('q8');
    expect(body.get('dry_run')).toBe('1');
    expect(body.get('default_vat_rate')).toBe('22');
    expect(body.get('column_mapping[date]')).toBe('Data');
    expect(body.get('column_mapping[plate]')).toBe('Targa');
    expect(body.has('column_mapping[vat]')).toBe(false);
    expect((body.get('file') as File).name).toBe('fuel.csv');
    req.flush({ data: {} });
  });

  it('calculates the fringe benefit and registers the Swiss VAT adjustment', () => {
    service.getFringeBenefits('2026-03').subscribe();
    const list = http.expectOne((r) => r.url === `${base}/fringe-benefits`);
    expect(list.request.params.get('period')).toBe('2026-03');
    list.flush({ data: [], meta: { period: '2026-03', totals: {} } });

    service.calculateFringeBenefits('2026-03', true).subscribe();
    const calculate = http.expectOne(`${base}/fringe-benefits/calculate`);
    expect(calculate.request.method).toBe('POST');
    expect(calculate.request.body).toEqual({ period: '2026-03', sync_payroll: true });
    calculate.flush({ data: {} });

    service.registerSwissVat(2026).subscribe();
    const vat = http.expectOne(`${base}/fringe-benefits/swiss-vat`);
    expect(vat.request.body).toMatchObject({ year: 2026 });
    vat.flush({ data: {} });
  });

  it('handles the pool booking lifecycle', () => {
    service.getPoolAvailability('2026-03-05 08:00:00', '2026-03-05 18:00:00').subscribe();
    const availability = http.expectOne((r) => r.url === `${base}/pool-bookings/availability`);
    expect(availability.request.params.get('from')).toBe('2026-03-05 08:00:00');
    availability.flush({ data: [] });

    service.startPoolBooking('pb-1', { start_odometer_km: 100 }).subscribe();
    http.expectOne(`${base}/pool-bookings/pb-1/start`).flush({ data: {} });

    service.completePoolBooking('pb-1', { end_odometer_km: 180 }).subscribe();
    http.expectOne(`${base}/pool-bookings/pb-1/complete`).flush({ data: {} });

    service.cancelPoolBooking('pb-2').subscribe();
    http.expectOne(`${base}/pool-bookings/pb-2/cancel`).flush({ data: {} });
  });
});
