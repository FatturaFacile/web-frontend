import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceBudgetsComponent } from './ai-governance-budgets.component';
import {
  all,
  baseProviders,
  budgetFixture,
  byId,
  inBody,
  ok,
  settle,
} from './ai-governance.testing';

describe('AiGovernanceBudgetsComponent', () => {
  let fixture: ComponentFixture<AiGovernanceBudgetsComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceBudgetsComponent);
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      budgets: vi.fn(() =>
        ok([
          budgetFixture(),
          budgetFixture({
            id: 'bud-2',
            level: 'user',
            user_id: 'u1',
            monthly_token_limit: null,
            monthly_cost_limit: '20.0000',
            usage: {
              tokens: 0,
              cost: 0,
              token_percent: null,
              cost_percent: 0,
              percent: 0,
              state: 'ok',
            },
          }),
        ]),
      ),
      createBudget: vi.fn(() => ok(budgetFixture())),
      updateBudget: vi.fn(() => ok(budgetFixture())),
      deleteBudget: vi.fn(() => ok(null)),
    };
    TestBed.configureTestingModule({
      providers: baseProviders([
        { provide: AiGovernanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    vi.restoreAllMocks();
  });

  it('lists the budgets with scope, limits and the state of the month', async () => {
    await create();

    expect(all(fixture, '[data-testid^="budget-"]')).toHaveLength(2);
    expect(byId(fixture, 'budget-bud-1')?.textContent).toContain('AI_GOV.LEVEL_TENANT');
    expect(byId(fixture, 'budget-bud-1')?.textContent).toContain('1,000');
    expect(byId(fixture, 'budget-bud-1')?.textContent).toContain('AI_GOV.UNLIMITED');
    expect(byId(fixture, 'state-bud-1')?.textContent).toContain('AI_GOV.BUDGET_STATE_WARNING');
    expect(byId(fixture, 'budget-bud-2')?.textContent).toContain('AI_GOV.LEVEL_USER');
    expect(byId(fixture, 'budget-bud-2')?.textContent).toContain('20.00 CHF');
  });

  it('refuses to save a budget without any limit', async () => {
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(api['createBudget']).not.toHaveBeenCalled();
    expect(inBody('form-error')?.textContent).toContain('AI_GOV.A_LIMIT_IS_REQUIRED');
  });

  it('creates a budget with its caps and reloads the list', async () => {
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);
    const tokens = inBody('f-tokens')?.querySelector('input') as HTMLInputElement;
    tokens.value = '5000';
    tokens.dispatchEvent(new Event('input'));
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(api['createBudget']).toHaveBeenCalledWith(
      expect.objectContaining({
        currency: 'CHF',
        feature_code: 'all',
        monthly_token_limit: 5000,
        hard_cap_enabled: true,
        alert_threshold_percent: 80,
      }),
    );
    expect(api['budgets']).toHaveBeenCalledTimes(2);
  });

  it('edits and removes a budget', async () => {
    await create();
    byId(fixture, 'edit-bud-1')?.click();
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(api['updateBudget']).toHaveBeenCalledWith(
      'bud-1',
      expect.objectContaining({ monthly_token_limit: 1000 }),
    );

    (
      fixture.componentInstance as unknown as {
        remove: (budget: ReturnType<typeof budgetFixture>) => void;
      }
    ).remove(budgetFixture());

    expect(api['deleteBudget']).toHaveBeenCalledWith('bud-1');
  });

  it('shows an error when the budgets cannot be loaded', async () => {
    api['budgets'].mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
  });
});
