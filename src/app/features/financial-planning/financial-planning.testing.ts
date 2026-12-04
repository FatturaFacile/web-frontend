import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { FinancialPlanningApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { COMPARE, META, PLAN, PLAN_SUMMARY, scenario, SIMULATION } from './financial-planning.fixtures';
import { FinancialPlanningStore } from './financial-planning.store';

const envelope = <T>(data: T) => of({ success: true, message: 'ok', data });

export type ApiMock = Record<string, ReturnType<typeof vi.fn>>;

export const messageSpy = { success: vi.fn(), error: vi.fn() };

/** The dictionary stub: keys come back as written, so the specs assert on the keys the screens use. */
export const translateStub = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  locale: () => 'en',
  formatOverrides: () => null,
};

/** Configures TestBed with the real store over a mocked API and loads the plan, the way the page does. */
export async function setupFinancialPlanning(extra: unknown[] = []): Promise<{ api: ApiMock; store: InstanceType<typeof FinancialPlanningStore> }> {
  vi.clearAllMocks();
  const api: ApiMock = {
    getMeta: vi.fn(() => envelope(META)),
    listPlans: vi.fn(() => of({ success: true, message: 'ok', data: [PLAN_SUMMARY], meta: { current_page: 1, per_page: 100, total: 1, last_page: 1 } })),
    getPlan: vi.fn(() => envelope(PLAN)),
    simulate: vi.fn(() => envelope(SIMULATION)),
    compare: vi.fn(() => envelope(COMPARE)),
    createScenario: vi.fn(() => envelope(scenario('custom', 'sc-new', { dso: 50 }, 'Cost cut'))),
    deleteScenario: vi.fn(() => envelope(null)),
    updateScenario: vi.fn((_plan: string, id: string) => envelope(scenario('base', id))),
    replaceItems: vi.fn(() => envelope(PLAN)),
    createPlan: vi.fn(() => envelope(PLAN)),
    deletePlan: vi.fn(() => envelope(null)),
    monteCarlo: vi.fn(),
    export: vi.fn(() => of(new Blob(['x']))),
  };
  TestBed.configureTestingModule({
    providers: [
      FinancialPlanningStore,
      { provide: FinancialPlanningApiService, useValue: api },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateStub },
      provideNzIcons(icons),
      ...(extra as never[]),
    ],
  });
  const store = TestBed.inject(FinancialPlanningStore);
  await store.init();
  await new Promise((resolve) => setTimeout(resolve, 10));

  return { api, store };
}
