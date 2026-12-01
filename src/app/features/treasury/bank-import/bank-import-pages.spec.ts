import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankImportApiService, I18nService } from '@core';
import { icons } from '../../../icons-provider';
import { renderPageWithEmptyBackend } from '../../../../testing/component-smoke';
import { BankImportManagePageComponent } from './bank-import-manage.page';
import { BankImportRuleFormComponent } from './bank-import-rule-form.component';
import { BankImportWizardPageComponent } from './bank-import-wizard.page';
import { BankImportLookup } from './bank-import.stores';
import { TESTER_DEBOUNCE_MS } from './bank-import.util';

describe('Bank statement import pages boot against an empty backend', () => {
  it('shows the wizard on the source step with the four steps and the next button locked', async () => {
    const { fixture } = await renderPageWithEmptyBackend(BankImportWizardPageComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('nz-step')).toHaveLength(4);
    expect(root.querySelector('app-bank-import-step-source')).not.toBeNull();
    expect(root.querySelector<HTMLButtonElement>('[data-test="next"]')?.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('[data-test="back"]')?.disabled).toBe(true);
  });

  it('shows the management page with its three tabs', async () => {
    const { fixture } = await renderPageWithEmptyBackend(BankImportManagePageComponent);

    expect(fixture.nativeElement.querySelectorAll('.ant-tabs-tab').length).toBe(3);
  });
});

describe('BankImportRuleFormComponent live tester', () => {
  let fixture: ComponentFixture<BankImportRuleFormComponent>;
  let api: { testRule: ReturnType<typeof vi.fn>; createRule: ReturnType<typeof vi.fn> };

  interface FormShape {
    patch: (change: Record<string, unknown>) => void;
    rows: () => { result: { index: number }; segments: { text: string; hit: boolean }[] }[];
    response: () => { valid: boolean } | null;
    patternError: () => string | null;
  }
  const form = () => fixture.componentInstance as unknown as FormShape;

  const answer = {
    valid: true,
    error: null,
    error_detail: null,
    results: [
      {
        index: 1,
        matched: true,
        error: null,
        text: 'Payment INV-001 thanks',
        matched_text: 'INV-001',
        start: 8,
        length: 7,
        groups: { '0': 'INV-001', '1': '001' },
        extracted: '001',
        simulated: null,
      },
    ],
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      testRule: vi.fn().mockReturnValue(of({ success: true, message: 'ok', data: answer })),
      createRule: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [BankImportRuleFormComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: BankImportApiService, useValue: api },
        {
          provide: BankImportLookup,
          useValue: {
            meta: signal(null),
            glAccounts: signal([]),
            loadGlAccounts: vi.fn(),
            glAccountLabel: () => '',
          },
        },
        {
          provide: I18nService,
          useValue: {
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(BankImportRuleFormComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('samples', [{ index: 1, description: 'Payment INV-001 thanks' }]);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not call the API while the pattern is empty', async () => {
    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS * 2);
    expect(api.testRule).not.toHaveBeenCalled();
  });

  it('waits 300 ms after the last keystroke and then tests the draft on the samples', async () => {
    form().patch({ pattern: 'INV' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS / 2);
    form().patch({ pattern: 'INV-(\\d+)' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS / 2);
    expect(api.testRule).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS);

    expect(api.testRule).toHaveBeenCalledTimes(1);
    const request = api.testRule.mock.calls[0][0] as {
      rule: { pattern: string };
      samples: unknown[];
    };
    expect(request.rule.pattern).toBe('INV-(\\d+)');
    expect(request.samples).toHaveLength(1);
  });

  it('shows the matched part of each line', async () => {
    form().patch({ pattern: 'INV-(\\d+)' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    const rows = form().rows();
    expect(rows).toHaveLength(1);
    expect(rows[0].segments.find((segment) => segment.hit)?.text).toBe('INV-001');
  });

  it('shows the pattern error when the pattern is not valid', async () => {
    api.testRule.mockReturnValue(
      of({
        success: true,
        message: 'ok',
        data: { valid: false, error: 'regex_invalid', error_detail: 'Unmatched (', results: [] },
      }),
    );
    form().patch({ pattern: '(' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TESTER_DEBOUNCE_MS + 10);
    fixture.detectChanges();

    expect(form().response()?.valid).toBe(false);
    expect(form().patternError()).toBe('Unmatched (');
    expect(form().rows()).toEqual([]);
  });
});
