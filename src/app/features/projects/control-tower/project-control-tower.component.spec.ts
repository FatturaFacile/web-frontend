import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ProjectControlTowerRepository } from '../../../data-access/projects/project-control-tower.repository';
import { ProjectControlTowerComponent } from './project-control-tower.component';

describe('ProjectControlTowerComponent', () => {
  it('loads control tower data and displays CFO red alert when onerous', () => {
    const repoMock = {
      getControlTower: vi.fn().mockReturnValue(
        of({
          project_id: 'proj-1',
          kpis: {
            contracted_revenue: 100000,
            total_baseline: 80000,
            total_variations: 0,
            total_revised_budget: 80000,
            total_committed: 10000,
            total_accrued: 0,
            total_actual: 50000,
            total_exposure: 60000,
            total_etc: 50000,
            total_eac: 110000,
            initial_margin_pct: 20,
            expected_margin_pct: -10,
            cfo_red_alert: true,
          },
          wbs_rows: [],
          latest_valuation: null,
          pending_derogations: [],
        }),
      ),
      getSCurve: vi.fn().mockReturnValue(of([])),
      updateWbsEtc: vi.fn().mockReturnValue(of(undefined)),
      approveDerogation: vi.fn().mockReturnValue(of(undefined)),
      convertDerogationToChangeOrder: vi.fn().mockReturnValue(of(undefined)),
      runWipValuation: vi.fn().mockReturnValue(of(null)),
    };

    TestBed.configureTestingModule({
      imports: [ProjectControlTowerComponent, TranslateModule.forRoot()],
      providers: [{ provide: ProjectControlTowerRepository, useValue: repoMock }],
    });

    const fixture = TestBed.createComponent(ProjectControlTowerComponent);
    fixture.componentRef.setInput('projectId', 'proj-1');
    fixture.detectChanges();

    expect(repoMock.getControlTower).toHaveBeenCalledWith('proj-1');
    expect(fixture.componentInstance.tower()?.kpis.cfo_red_alert).toBe(true);
  });
});
