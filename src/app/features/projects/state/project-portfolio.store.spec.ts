import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ProjectPortfolioRepository } from '@data-access/repositories/project-portfolio.repository';
import { ProjectPortfolioStore } from './project-portfolio.store';

describe('ProjectPortfolioStore', () => {
  it('loads portfolio KPIs and projects and toggles critical path filter', async () => {
    const repoMock = {
      getPortfolio: vi.fn().mockReturnValue(
        of({
          success: true,
          message: 'ok',
          data: {
            kpis: {
              total_projects: 1,
              active_projects: 1,
              total_planned_revenue: 10000,
              total_planned_cost: 5000,
              total_actual_cost: 2000,
              average_percent_complete: 50,
            },
            projects: [],
          },
        }),
      ),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: ProjectPortfolioRepository, useValue: repoMock }],
    });

    const store = TestBed.inject(ProjectPortfolioStore);
    await store.loadPortfolio();

    expect(store.kpis().total_projects).toBe(1);
    expect(store.criticalPathOnly()).toBe(false);
    store.toggleCriticalPathOnly();
    expect(store.criticalPathOnly()).toBe(true);
  });
});
