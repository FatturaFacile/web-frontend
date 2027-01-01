import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PO_STAGES, PoEligibility, PoStage } from '@domain/procurement/supplier-master.models';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SupplierMasterApiService } from './supplier-master-api.service';

describe('SupplierMasterApiService purchase order eligibility', () => {
  const url = `${environment.apiBaseUrl}/procurement/supplier-master/suppliers/sup-1/po-eligibility`;
  let service: SupplierMasterApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SupplierMasterApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const answer = (stage: PoStage) =>
    http
      .expectOne((req) => req.url === url && req.params.get('stage') === stage)
      .flush({ data: { supplier_id: 'sup-1', stage, eligible: stage !== 'payment', issues: [] } });

  it('asks every stage and keys the answers by stage', () => {
    let result: PoEligibility | undefined;

    service.eligibility('sup-1').subscribe((value) => (result = value));
    PO_STAGES.forEach(answer);

    expect(result?.issue.stage).toBe('issue');
    expect(result?.payment.eligible).toBe(false);
  });

  it('asks a single stage', () => {
    let stage: PoStage | undefined;

    service.stageEligibility('sup-1', 'approve').subscribe((value) => (stage = value.stage));
    answer('approve');

    expect(stage).toBe('approve');
  });
});
