import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { ControllingApiService } from './controlling-api.service';

describe('ControllingApiService', () => {
  const budgets = `${environment.apiBaseUrl}/budgets`;
  let service: ControllingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ControllingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('changes the header of a budget and deletes it', () => {
    service.updateBudget('b1', { name: 'Budget 2027' }).subscribe();
    const change = http.expectOne(`${budgets}/b1`);
    expect(change.request.method).toBe('PUT');
    expect(change.request.body).toEqual({ name: 'Budget 2027' });
    change.flush({ data: {} });

    service.deleteBudget('b1').subscribe();
    const removal = http.expectOne(`${budgets}/b1`);
    expect(removal.request.method).toBe('DELETE');
    removal.flush(null);
  });
});
