import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { AiOrchestratorApiService } from './ai-orchestrator-api.service';

describe('AiOrchestratorApiService', () => {
  let service: AiOrchestratorApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/ai-orchestrator`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AiOrchestratorApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AiOrchestratorApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lists the routing policies', () => {
    service.listPolicies().subscribe();
    const request = httpTesting.expectOne(`${base}/routing-policies`);
    expect(request.request.method).toBe('GET');
    request.flush({ data: [] });
  });

  it('saves the policy of a capability with PUT on its own path', () => {
    service
      .savePolicy('ChatCopilot', {
        primary_provider: 'LocalOllama',
        model_identifier: 'llama3.3:70b',
        data_residency_mode: 'StrictLocalOnPremiseOnly',
        enable_pii_scrubbing_before_cloud_call: true,
        is_active: true,
      })
      .subscribe();
    const request = httpTesting.expectOne(`${base}/routing-policies/ChatCopilot`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ primary_provider: 'LocalOllama' });
    request.flush({ data: {} });
  });

  it('tests the connectivity with the values of the form', () => {
    service
      .testConnectivity({
        task_capability: 'DocumentVisionOcr',
        provider: 'LocalOllama',
        model: 'qwen2.5vl:7b',
      })
      .subscribe();
    const request = httpTesting.expectOne(`${base}/routing-policies/test-connectivity`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ task_capability: 'DocumentVisionOcr' });
    request.flush({ data: {} });
  });

  it('sets the residency mode and the budget cap of the whole company', () => {
    service.setResidency('EuChRegionOnly').subscribe();
    const residency = httpTesting.expectOne(`${base}/residency`);
    expect(residency.request.method).toBe('PUT');
    expect(residency.request.body).toEqual({ data_residency_mode: 'EuChRegionOnly' });
    residency.flush({ data: [] });

    service
      .setBudgetCap({
        monthly_token_budget_cap_amount: 250,
        budget_currency: 'CHF',
        degrade_to_local_on_budget_exceeded: true,
      })
      .subscribe();
    const budget = httpTesting.expectOne(`${base}/budget-cap`);
    expect(budget.request.method).toBe('PUT');
    expect(budget.request.body).toMatchObject({ monthly_token_budget_cap_amount: 250 });
    budget.flush({ data: [] });
  });

  it('reads the consumption of a period and drops the empty filters', () => {
    service.getConsumption({ from: '2028-03-01', to: '' }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/telemetry/consumption`);
    expect(request.request.params.get('from')).toBe('2028-03-01');
    expect(request.request.params.has('to')).toBe(false);
    request.flush({ data: {} });
  });

  it('dispatches a prompt and searches the knowledge index', () => {
    service.dispatch({ task_capability: 'ChatCopilot', prompt: 'hello' }).subscribe();
    const dispatch = httpTesting.expectOne(`${base}/dispatch`);
    expect(dispatch.request.method).toBe('POST');
    dispatch.flush({ data: {} });

    service.ragSearch({ query: 'invoice', limit: 3 }).subscribe();
    const search = httpTesting.expectOne(`${base}/rag/search`);
    expect(search.request.body).toEqual({ query: 'invoice', limit: 3 });
    search.flush({ data: [] });
  });
});
