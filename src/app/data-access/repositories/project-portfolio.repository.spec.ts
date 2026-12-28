import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectPortfolioRepository } from './project-portfolio.repository';

describe('ProjectPortfolioRepository', () => {
  const base = `${environment.apiBaseUrl}/project-portfolio`;
  let repository: ProjectPortfolioRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repository = TestBed.inject(ProjectPortfolioRepository);
    http = TestBed.inject(HttpTestingController);
  });

  it('lists the portfolio from the project-portfolio endpoint', () => {
    repository.getPortfolio({ status: 'active' }).subscribe();

    const request = http.expectOne((r) => r.url === base);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('status')).toBe('active');
    request.flush({ success: true, message: '', data: { kpis: {}, projects: [] } });
    http.verify();
  });

  it('recalculates the critical path of one project', () => {
    repository.recalculateCpm('p-1').subscribe();

    const request = http.expectOne(`${base}/p-1/recalculate-cpm`);
    expect(request.request.method).toBe('POST');
    request.flush({ success: true, message: '', data: null });
    http.verify();
  });
});
