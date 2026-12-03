import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GrDossierPayload, GrProjectPayload } from '../models';
import { GrantsApiService } from './grants-api.service';

describe('GrantsApiService', () => {
  let service: GrantsApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/grants`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GrantsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GrantsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const project: GrProjectPayload = {
    code: 'T50-001',
    title: 'Line 4',
    project_type: 'Transition50_IT',
    cup_code: 'J12F24000010001',
    granting_authority: 'GSE',
    external_portal_ref: null,
    statutory_clause_template: null,
    start_date: null,
    end_date: null,
    total_approved_budget: 1000000,
    approved_grant_amount: 350000,
    cash_contribution_budget: null,
    in_kind_contribution_budget: null,
    double_dipping_strict_lock: true,
  };
  const dossier: GrDossierPayload = {
    fixed_asset_id: null,
    iot_device_id: null,
    investment_amount: 1000000,
    pv_investment_amount: null,
    energy_reduction_facility_pct: 4,
    energy_reduction_process_pct: null,
    energy_savings_tep: null,
    pv_module_enea_registry_tier: 'none',
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    ['listProjects', 'GET', 'projects', () => service.listProjects({ search: 'line' })],
    ['getProject', 'GET', 'projects/p1', () => service.getProject('p1')],
    ['createProject', 'POST', 'projects', () => service.saveProject(project)],
    ['updateProject', 'PUT', 'projects/p1', () => service.saveProject(project, 'p1')],
    ['deleteProject', 'DELETE', 'projects/p1', () => service.deleteProject('p1')],
    ['getBalance', 'GET', 'projects/p1/balance', () => service.getBalance('p1')],
    ['listMilestones', 'GET', 'projects/p1/milestones', () => service.listMilestones('p1')],
    [
      'listPartnerPayments',
      'GET',
      'projects/p1/partner-payments',
      () => service.listPartnerPayments('p1'),
    ],
    [
      'addPartnerPayment',
      'POST',
      'projects/p1/partner-payments',
      () =>
        service.addPartnerPayment('p1', {
          milestone_id: null,
          partner_code: 'ETH',
          invoice_ref: null,
          amount: 5000,
          paid_at: null,
        }),
    ],
    [
      'linkPurchaseOrder',
      'POST',
      'projects/p1/purchase-orders',
      () => service.linkPurchaseOrder('p1', 'po1'),
    ],
    ['listDossiers', 'GET', 'dossiers', () => service.listDossiers({ project_id: 'p1' })],
    ['getDossier', 'GET', 'dossiers/d1', () => service.getDossier('d1')],
    ['simulate', 'POST', 'dossiers/simulate', () => service.simulate(dossier)],
    ['createDossier', 'POST', 'projects/p1/dossiers', () => service.createDossier('p1', dossier)],
    ['updateDossier', 'PUT', 'dossiers/d1', () => service.updateDossier('d1', dossier)],
    [
      'exAnte',
      'POST',
      'dossiers/d1/ex-ante',
      () => service.exAnte('d1', { protocol: 'GSE-1', date: '2026-01-10', status: 'accepted' }),
    ],
    [
      'interconnection',
      'POST',
      'dossiers/d1/interconnection',
      () =>
        service.interconnection('d1', { date: '2026-03-01', verified: true, iot_device_id: null }),
    ],
    [
      'exPost',
      'POST',
      'dossiers/d1/ex-post',
      () => service.exPost('d1', { protocol: 'GSE-2', date: '2026-04-01', status: 'submitted' }),
    ],
    [
      'auditorCertification',
      'POST',
      'dossiers/d1/auditor-certification',
      () =>
        service.auditorCertification('d1', {
          reference: 'REV-9',
          date: '2026-04-10',
          certified: true,
        }),
    ],
    ['closeDossier', 'POST', 'dossiers/d1/close', () => service.closeDossier('d1')],
    ['getPillars', 'GET', 'dossiers/d1/pillars', () => service.getPillars('d1')],
    ['syncDossier', 'POST', 'dossiers/d1/sync', () => service.syncDossier('d1', 2027)],
    [
      'getDeferredIncome',
      'GET',
      'dossiers/d1/deferred-income',
      () => service.getDeferredIncome('d1'),
    ],
    [
      'listInvoiceChecks',
      'GET',
      'invoice-checks',
      () => service.listInvoiceChecks({ project_id: 'p1', open_only: true }),
    ],
    [
      'scanInvoice',
      'POST',
      'invoice-checks/scan',
      () => service.scanInvoice({ project_id: 'p1', xml: '<FatturaElettronica/>' }),
    ],
    ['getInvoiceCheck', 'GET', 'invoice-checks/c1', () => service.getInvoiceCheck('c1')],
    [
      'draftRegularization',
      'POST',
      'invoice-checks/c1/regularization',
      () => service.draftRegularization('c1', 'TD20', null),
    ],
    [
      'completeRegularization',
      'POST',
      'invoice-checks/c1/regularization/complete',
      () => service.completeRegularization('c1', 'done'),
    ],
    ['getMatrix', 'GET', 'timesheets/matrix', () => service.getMatrix('p1', 2026, 3)],
    [
      'createTimesheet',
      'POST',
      'timesheets',
      () =>
        service.saveTimesheet({
          project_id: 'p1',
          employee_id: 'e1',
          period_year: 2026,
          period_month: 3,
          contribution_type: 'RD_IT',
          role_category: null,
          hours_logged: 40,
        }),
    ],
    [
      'updateTimesheet',
      'PUT',
      'timesheets/t1',
      () =>
        service.saveTimesheet(
          {
            project_id: 'p1',
            employee_id: 'e1',
            period_year: 2026,
            period_month: 3,
            contribution_type: 'RD_IT',
            role_category: null,
            hours_logged: 50,
          },
          't1',
        ),
    ],
    ['submitTimesheet', 'POST', 'timesheets/t1/submit', () => service.submitTimesheet('t1')],
    [
      'signTimesheet',
      'POST',
      'timesheets/t1/sign',
      () => service.signTimesheet('t1', 'researcher'),
    ],
    ['certifyTimesheet', 'POST', 'timesheets/t1/certify', () => service.certifyTimesheet('t1')],
    ['deleteTimesheet', 'DELETE', 'timesheets/t1', () => service.deleteTimesheet('t1')],
    ['listQuotas', 'GET', 'f24-ceilings', () => service.listQuotas({ dossier_id: 'd1' })],
    ['utilizeQuota', 'POST', 'f24-ceilings/q1/utilize', () => service.utilizeQuota('q1', 1000)],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the filters of the project list as query parameters', () => {
    service.listProjects({ project_type: 'Innosuisse_CH', search: 'ai' }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/projects`);
    expect(request.request.params.get('project_type')).toBe('Innosuisse_CH');
    expect(request.request.params.get('search')).toBe('ai');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('asks only the open anomalies of the inspector when requested', () => {
    service.listInvoiceChecks({ open_only: true }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/invoice-checks`);
    expect(request.request.params.get('open_only')).toBe('1');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('posts the role of the signature', () => {
    service.signTimesheet('t1', 'pm').subscribe();

    const request = httpTesting.expectOne(`${base}/timesheets/t1/sign`);
    expect(request.request.body).toEqual({ role: 'pm' });
    request.flush({ success: true, message: 'ok', data: null });
  });
});
