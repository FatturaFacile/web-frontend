import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FiscalEngineApiService, FiscalRule, PermissionsService, TranslateService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalRulesComponent } from './fiscal-rules.component';

const companyRule: FiscalRule = {
  id: 'rule-company-1',
  scope: 'company',
  country: 'CH',
  rule_type: 'vat',
  code: 'STD',
  value_decimal: '8.100000',
  value: null,
  valid_from: '2026-01-01',
  valid_to: null,
  is_active: true,
  legal_reference: 'MWSTG Art. 25',
  notes: 'Standard rate',
};

describe('FiscalRulesComponent', () => {
  let api: {
    listRules: ReturnType<typeof vi.fn>;
    createRule: ReturnType<typeof vi.fn>;
    updateRule: ReturnType<typeof vi.fn>;
    deleteRule: ReturnType<typeof vi.fn>;
  };
  let message: { success: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    api = {
      listRules: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: [companyRule],
          meta: { current_page: 1, from: 1, last_page: 1, per_page: 50, to: 1, total: 1 },
        }),
      ),
      createRule: vi.fn(() => of({ success: true, message: 'ok', data: companyRule })),
      updateRule: vi.fn(() => of({ success: true, message: 'ok', data: companyRule })),
      deleteRule: vi.fn(() => of({ success: true, message: 'ok', data: null })),
    };
    message = { success: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [FiscalRulesComponent],
      providers: [
        provideRouter([]),
        { provide: FiscalEngineApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: NzMessageService, useValue: message },
        {
          provide: TranslateService,
          useValue: { instant: (key: string) => key, translate: (key: string) => key },
        },
      ],
    }).compileComponents();
  });

  it('loads rules on initialization and supports filtering and resetting', async () => {
    const fixture = TestBed.createComponent(FiscalRulesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(api.listRules).toHaveBeenCalledTimes(1);
    component.applyFilters();
    expect(api.listRules).toHaveBeenCalledTimes(2);
    component.resetFilters();
    expect(api.listRules).toHaveBeenCalledTimes(3);
    component.onPageChange(2);
    expect(api.listRules).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('creates, edits, and deletes company fiscal rules', async () => {
    const fixture = TestBed.createComponent(FiscalRulesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.openCreateModal();
    await component.saveRule();
    expect(api.createRule).toHaveBeenCalledTimes(1);
    expect(message.success).toHaveBeenCalledWith('fiscal_engine.messages.created');

    component.openEditModal(companyRule);
    await component.saveRule();
    expect(api.updateRule).toHaveBeenCalledWith('rule-company-1', expect.any(Object));
    expect(message.success).toHaveBeenCalledWith('fiscal_engine.messages.updated');

    await component.deleteRule('rule-company-1');
    expect(api.deleteRule).toHaveBeenCalledWith('rule-company-1');
    expect(message.success).toHaveBeenCalledWith('fiscal_engine.messages.deleted');
  });
});
