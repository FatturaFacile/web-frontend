import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';

describe('AiGovernanceApiService', () => {
  let service: AiGovernanceApiService;
  let http: HttpTestingController;

  const expectCall = (method: string, suffix: string) =>
    http.expectOne((r) => r.method === method && r.url.endsWith(`/ai-governance${suffix}`));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AiGovernanceApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads and changes the policy', () => {
    service.policy().subscribe();
    expectCall('GET', '/policy').flush({});
    service.updatePolicy({ default_redaction_mode: 'balanced' }).subscribe();
    expect(expectCall('PUT', '/policy').request.body).toEqual({
      default_redaction_mode: 'balanced',
    });
  });

  it('manages the routing rules and tests a connection', () => {
    service.routingRules().subscribe();
    expectCall('GET', '/routing-policies').flush({});
    service
      .createRoutingRule({
        data_sensitivity_class: 'internal',
        primary_provider: 'ollama',
        model_name: 'm',
        api_key: 'k',
      })
      .subscribe();
    expect(expectCall('POST', '/routing-policies').request.body.api_key).toBe('k');
    service.updateRoutingRule('r1', { model_name: 'x' }).subscribe();
    expectCall('PUT', '/routing-policies/r1');
    service.deleteRoutingRule('r1').subscribe();
    expectCall('DELETE', '/routing-policies/r1');
    service.testRoutingRule('r1').subscribe();
    expectCall('POST', '/routing-policies/r1/test');
  });

  it('manages the budgets and reads the summary of a period', () => {
    service.budgets('2026-12').subscribe();
    expect(expectCall('GET', '/budgets').request.params.get('period')).toBe('2026-12');
    service.budgets().subscribe();
    expect(expectCall('GET', '/budgets').request.params.has('period')).toBe(false);
    service.createBudget({ currency: 'CHF', monthly_token_limit: 10 }).subscribe();
    expectCall('POST', '/budgets');
    service.updateBudget('b1', { hard_cap_enabled: false }).subscribe();
    expectCall('PUT', '/budgets/b1');
    service.deleteBudget('b1').subscribe();
    expectCall('DELETE', '/budgets/b1');
    service.summary('2026-12').subscribe();
    expect(expectCall('GET', '/finops/summary').request.params.get('period')).toBe('2026-12');
  });

  it('searches the register with the filters and drops the empty ones', () => {
    service.auditLogs({ status: 'completed', hitl_status: null, q: '', page: 2 }).subscribe();
    const request = expectCall('GET', '/audit-logs').request;

    expect(request.params.get('status')).toBe('completed');
    expect(request.params.get('page')).toBe('2');
    expect(request.params.has('hitl_status')).toBe(false);
    expect(request.params.has('q')).toBe(false);
  });

  it('verifies the chain, exports the CSV and reads one record', () => {
    service.verifyChain().subscribe();
    expectCall('GET', '/audit-logs/verify');
    service.exportAuditCsv({ status: 'error' }).subscribe();
    const exported = expectCall('GET', '/audit-logs/export');
    expect(exported.request.responseType).toBe('blob');
    expect(exported.request.params.get('format')).toBe('csv');
    service.auditLog('l1').subscribe();
    expectCall('GET', '/audit-logs/l1');
  });

  it('approves and rejects a review with the notes', () => {
    service.approve('l1', null).subscribe();
    expect(expectCall('POST', '/hitl/l1/approve').request.body).toEqual({ notes: null });
    service.reject('l1', 'wrong').subscribe();
    expect(expectCall('POST', '/hitl/l1/reject').request.body).toEqual({ notes: 'wrong' });
  });

  it('manages the opt-outs of subjects and of the signed-in user', () => {
    service.optOuts({ subject_type: 'customer', active: true }).subscribe();
    const list = expectCall('GET', '/opt-outs').request;
    expect(list.params.get('subject_type')).toBe('customer');
    expect(list.params.get('active')).toBe('true');
    service.createOptOut('customer', 'c1', 'letter').subscribe();
    expect(expectCall('POST', '/opt-outs').request.body).toEqual({
      subject_type: 'customer',
      subject_id: 'c1',
      reason: 'letter',
    });
    service.revokeOptOut('o1').subscribe();
    expectCall('DELETE', '/opt-outs/o1');
    service.optOutStatus('user', 'u1').subscribe();
    expect(expectCall('GET', '/opt-outs/status').request.params.get('subject_id')).toBe('u1');
    service.selfOptOut().subscribe();
    expectCall('GET', '/me/opt-out');
    service.setSelfOptOut(true, 'privacy').subscribe();
    expect(expectCall('PUT', '/me/opt-out').request.body).toEqual({
      opted_out: true,
      reason: 'privacy',
    });
  });

  it('calls the sandbox and reads the option lists', () => {
    service.testRedaction({ text: 'x', data_sensitivity_class: 'confidential' }).subscribe();
    expect(expectCall('POST', '/playground/test-redaction').request.body.text).toBe('x');
    service.options().subscribe();
    expectCall('GET', '/options');
  });
});
