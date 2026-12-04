import { ComponentFixture, TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceOverviewComponent } from './ai-governance-overview.component';
import { all, baseProviders, byId, ok, settle, summaryFixture } from './ai-governance.testing';

describe('AiGovernanceOverviewComponent', () => {
  let fixture: ComponentFixture<AiGovernanceOverviewComponent>;
  let api: { summary: ReturnType<typeof vi.fn> };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceOverviewComponent);
    await settle(fixture);
  }

  beforeEach(() => {
    api = { summary: vi.fn(() => ok(summaryFixture())) };
    TestBed.configureTestingModule({
      providers: baseProviders([{ provide: AiGovernanceApiService, useValue: api }]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    vi.restoreAllMocks();
  });

  it('shows the KPI cards of the period', async () => {
    await create();

    expect(byId(fixture, 'kpi-tokens')?.textContent).toContain('12,345');
    expect(byId(fixture, 'kpi-cost')?.textContent).toContain('12.50');
    expect(byId(fixture, 'kpi-pii')?.textContent).toContain('77');
    expect(byId(fixture, 'kpi-sovereign')?.textContent).toContain('75');
    expect(byId(fixture, 'kpi-cloud')?.textContent).toContain('25');
    expect(byId(fixture, 'kpi-hitl')?.textContent).toContain('2');
    expect(byId(fixture, 'kpi-blocked')?.textContent).toContain('3');
  });

  it('shows one progress bar per budget with its threshold state', async () => {
    await create();

    expect(all(fixture, '[data-testid^="budget-"]')).toHaveLength(2);
    expect(byId(fixture, 'budget-bud-1')?.textContent).toContain('AI_GOV.BUDGET_STATE_WARNING');
    expect(byId(fixture, 'budget-bud-2')?.textContent).toContain('AI_GOV.BUDGET_STATE_EXCEEDED');
  });

  it('breaks the consumption down by feature, department, user and model', async () => {
    await create();

    expect(byId(fixture, 'by-feature')?.textContent).toContain('AI_GOV.FEATURE_COPILOT');
    expect(byId(fixture, 'by-department')?.textContent).toContain('AI_GOV.UNASSIGNED');
    expect(byId(fixture, 'by-user')?.textContent).toContain('Anna Verdi');
    expect(byId(fixture, 'by-model')?.textContent).toContain('llama3.1:8b');
  });

  it('says so when there is no budget', async () => {
    api.summary.mockReturnValue(ok({ ...summaryFixture(), budgets: [] }));
    await create();

    expect(byId(fixture, 'no-budgets')).not.toBeNull();
  });

  it('reloads on demand', async () => {
    await create();
    byId(fixture, 'refresh')?.click();
    await settle(fixture);

    expect(api.summary).toHaveBeenCalledTimes(2);
  });

  it('shows an error when the summary cannot be loaded', async () => {
    api.summary.mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
    expect(byId(fixture, 'kpis')).toBeNull();
  });
});
