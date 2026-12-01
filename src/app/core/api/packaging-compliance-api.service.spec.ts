import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PkgSpec } from '../models';
import { PackagingComplianceApiService } from './packaging-compliance-api.service';

const level: PkgSpec = {
  level: 'PRIMARY',
  material: 'PAPER',
  units_per_package: 6,
  packaging_unit_weight_kg: 0.25,
  returnable_container_type_id: null,
  swico_sens_tariff_code_ch: null,
  inobat_battery_category_ch: null,
  vetroswiss_prs_code_ch: null,
  battery_weight_kg: null,
  units_subject_to_vrg: null,
  conai_paid_upstream: false,
};

describe('PackagingComplianceApiService', () => {
  let service: PackagingComplianceApiService;
  let httpTesting: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PackagingComplianceApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PackagingComplianceApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getOptions', 'GET', 'packaging/options', () => service.getOptions()],
    ['getSpec', 'GET', 'products/p1/packaging-spec', () => service.getSpec('p1')],
    ['saveSpec', 'PUT', 'products/p1/packaging-spec', () => service.saveSpec('p1', [level])],
    [
      'estimate',
      'POST',
      'packaging/estimate',
      () => service.estimate({ product_id: 'p1', quantity: 12, levels: [level] }),
    ],
    ['getProfile', 'GET', 'contacts/c1/environmental-profile', () => service.getProfile('c1')],
    [
      'saveProfile',
      'PUT',
      'contacts/c1/environmental-profile',
      () =>
        service.saveProfile('c1', {
          conai_status: 'STANDARD_USER',
          exemption_plafond_percentage: 0,
        }),
    ],
    [
      'listTariffs',
      'GET',
      'packaging/tariffs',
      () => service.listTariffs({ country_iso: 'IT', q: 'paper' }),
    ],
    [
      'createTariff',
      'POST',
      'packaging/tariffs',
      () =>
        service.saveTariff(
          {
            country_iso: 'IT',
            scheme: 'CONAI',
            tariff_code: 'X',
            material: null,
            basis: 'WEIGHT',
            rate_per_ton: 10,
            rate_per_kg: null,
            rate_per_unit: null,
            currency: 'EUR',
            valid_from: '2026-01-01',
            valid_to: null,
          },
          null,
        ),
    ],
    [
      'updateTariff',
      'PUT',
      'packaging/tariffs/t1',
      () =>
        service.saveTariff(
          {
            country_iso: 'IT',
            scheme: 'CONAI',
            tariff_code: 'X',
            material: null,
            basis: 'WEIGHT',
            rate_per_ton: 10,
            rate_per_kg: null,
            rate_per_unit: null,
            currency: 'EUR',
            valid_from: '2026-01-01',
            valid_to: null,
          },
          't1',
        ),
    ],
    ['deleteTariff', 'DELETE', 'packaging/tariffs/t1', () => service.deleteTariff('t1')],
    ['listContainers', 'GET', 'packaging/container-types', () => service.listContainers()],
    [
      'createContainer',
      'POST',
      'packaging/container-types',
      () =>
        service.saveContainer(
          {
            code: 'EPAL',
            container_type: 'PALLET',
            name: 'EPAL pallet',
            product_id: null,
            deposit_unit_value: 12,
            currency: 'EUR',
            max_return_days: 30,
            is_active: true,
          },
          null,
        ),
    ],
    [
      'updateContainer',
      'PUT',
      'packaging/container-types/k1',
      () =>
        service.saveContainer(
          {
            code: 'EPAL',
            container_type: 'PALLET',
            name: 'EPAL pallet',
            product_id: null,
            deposit_unit_value: 12,
            currency: 'EUR',
            max_return_days: 30,
            is_active: false,
          },
          'k1',
        ),
    ],
    [
      'deleteContainer',
      'DELETE',
      'packaging/container-types/k1',
      () => service.deleteContainer('k1'),
    ],
    [
      'listLedger',
      'GET',
      'packaging/returnables/ledger',
      () => service.listLedger({ partner_id: 'p1' }),
    ],
    [
      'listBalances',
      'GET',
      'packaging/returnables/balances',
      () => service.listBalances({ overdue: 1 }),
    ],
    [
      'getStatement',
      'GET',
      'packaging/returnables/partners/p1/statement',
      () => service.getStatement('p1'),
    ],
    [
      'recordMovement',
      'POST',
      'packaging/returnables/movements',
      () =>
        service.recordMovement({
          partner_id: 'p1',
          partner_role: 'CUSTOMER',
          container_type_id: 'k1',
          movement_type: 'DELIVERY_OUT',
          quantity: 5,
          document_type: 'delivery_note',
          document_id: 'd1',
        }),
    ],
    [
      'reconcile',
      'POST',
      'packaging/returnables/reconcile',
      () => service.reconcile({ partner_id: 'p1', emit: true }),
    ],
    ['getDdtPackaging', 'GET', 'ddt/d1/packaging', () => service.getDdtPackaging('d1')],
    [
      'getDdtSuggestions',
      'GET',
      'ddt/d1/packaging/suggestions',
      () => service.getDdtSuggestions('d1'),
    ],
    [
      'getInvoicePackaging',
      'GET',
      'invoices/i1/packaging',
      () => service.getInvoicePackaging('i1'),
    ],
    [
      'recalculateInvoice',
      'POST',
      'invoices/i1/packaging/recalculate',
      () => service.recalculateInvoice('i1'),
    ],
    [
      'listDeclarations',
      'GET',
      'packaging/declarations',
      () => service.listDeclarations({ form: 'SWICO' }),
    ],
    [
      'previewDeclaration',
      'POST',
      'packaging/declarations/preview',
      () =>
        service.previewDeclaration({
          country_iso: 'IT',
          consortium_or_form_code: 'CONAI_MOD_6_1',
          period_type: 'MONTHLY',
          period_start: '2026-10-01',
        }),
    ],
    [
      'createDeclaration',
      'POST',
      'packaging/declarations',
      () =>
        service.createDeclaration({
          country_iso: 'CH',
          consortium_or_form_code: 'SWICO',
          period_type: 'ANNUAL',
          period_start: '2026-01-01',
          period_end: '2026-12-31',
        }),
    ],
    [
      'finalizeDeclaration',
      'POST',
      'packaging/declarations/x1/finalize',
      () => service.finalizeDeclaration('x1'),
    ],
    [
      'exportDeclaration',
      'GET',
      'packaging/declarations/x1/export',
      () => service.exportDeclaration('x1', 'xml'),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();
    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush(
      method === 'GET' && path.endsWith('/export')
        ? new Blob([])
        : { success: true, message: 'ok', data: null },
    );
  });

  it('replaces the levels of a product with the body { levels }', () => {
    service.saveSpec('p1', [level]).subscribe();
    const request = httpTesting.expectOne(`${base}/products/p1/packaging-spec`);
    expect(request.request.body).toEqual({ levels: [level] });
    request.flush({ success: true, message: 'ok', data: { product_id: 'p1', levels: [level] } });
  });

  it('sends the unsaved levels with the estimate', () => {
    service
      .estimate({ product_id: 'p1', quantity: 12, date: '2026-12-01', levels: [level] })
      .subscribe();
    const request = httpTesting.expectOne(`${base}/packaging/estimate`);
    expect(request.request.body).toEqual({
      product_id: 'p1',
      quantity: 12,
      date: '2026-12-01',
      levels: [level],
    });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('drops the empty filters of the tariff list and keeps the others as query parameters', () => {
    service
      .listTariffs({ country_iso: 'CH', scheme: '', active_on: '2026-12-01', q: 'glass', page: 2 })
      .subscribe();
    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/packaging/tariffs`,
    );
    expect(request.request.params.get('country_iso')).toBe('CH');
    expect(request.request.params.has('scheme')).toBe(false);
    expect(request.request.params.get('active_on')).toBe('2026-12-01');
    expect(request.request.params.get('q')).toBe('glass');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the movement with the document it belongs to', () => {
    service
      .recordMovement({
        partner_id: 'p1',
        partner_role: 'CARRIER',
        container_type_id: 'k1',
        movement_type: 'DELIVERY_OUT',
        quantity: 3,
        document_type: 'invoice',
        document_id: 'i9',
      })
      .subscribe();
    const request = httpTesting.expectOne(`${base}/packaging/returnables/movements`);
    expect(request.request.body).toMatchObject({
      document_type: 'invoice',
      document_id: 'i9',
      partner_role: 'CARRIER',
    });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('asks the export in the chosen format as a blob', () => {
    service.exportDeclaration('x1', 'pdf').subscribe();
    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/packaging/declarations/x1/export`,
    );
    expect(request.request.params.get('format')).toBe('pdf');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });
});
