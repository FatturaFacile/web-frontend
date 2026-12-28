import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { BillsPortfolioApiService } from './bills-portfolio-api.service';

describe('BillsPortfolioApiService', () => {
  const base = `${environment.apiBaseUrl}/bills-portfolio`;
  let service: BillsPortfolioApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BillsPortfolioApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('changes the details of an effect in the vault', () => {
    service.updateEffect('e1', { payment_place: 'Lugano', value_days: 2 }).subscribe();
    const req = http.expectOne(`${base}/effects/e1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ payment_place: 'Lugano', value_days: 2 });
    req.flush({ data: {} });
  });
});
