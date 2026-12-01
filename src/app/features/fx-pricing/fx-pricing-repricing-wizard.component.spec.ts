import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxPricingApiService, FxpRepriceResult, I18nService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxRepricingWizardComponent } from './fx-pricing-repricing-wizard.component';
import { breachedList, priceList, repricePreview, translateSpy, wrap } from './fx-pricing.testing';

describe('FxRepricingWizardComponent', () => {
  let fixture: ComponentFixture<FxRepricingWizardComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  // The wizard is a modal: its content lives in the overlay of the document.
  const body = () => document.body;
  const q = (key: string) => body().querySelector<HTMLElement>(`[data-test="${key}"]`);
  const text = (key: string) => q(key)?.textContent ?? '';
  const click = async (key: string) => {
    q(key)?.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const result = (): FxpRepriceResult => ({
    price_list: priceList({ pegged_fx_rate: '0.980000' }),
    price_list_id: 'pl-1',
    new_fx_rate: '0.980000',
    summary: repricePreview().summary,
  });

  async function open(list = breachedList()): Promise<void> {
    fixture = TestBed.createComponent(FxRepricingWizardComponent);
    fixture.componentRef.setInput('list', list);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      previewReprice: vi.fn().mockReturnValue(wrap(repricePreview())),
      applyReprice: vi.fn().mockReturnValue(wrap(result())),
      getSpotRate: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [FxRepricingWizardComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FxPricingApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('opens on the deviation summary with the rate the proposal suggests', async () => {
    await open();

    expect(q('wizard-step-1')).not.toBeNull();
    expect(text('wizard-reference')).toContain('0.9400');
    expect(text('wizard-spot')).toContain('0.9800');
    expect(text('wizard-deviation')).toContain('+4.2553 %');
    expect(text('wizard-proposed')).toContain('0.9800');
    expect(text('wizard-current')).toContain('0.9400');
    expect(fixture.componentInstance['store'].newRate()).toBe(0.98);
  });

  it('lets the user choose the latest spot rate as the new rate', async () => {
    api['getSpotRate'].mockReturnValue(
      wrap({
        from: 'EUR',
        to: 'CHF',
        rate: '0.9712',
        effective_date: '2028-03-05',
        source: 'SNB_BNS',
        path: 'direct',
      }),
    );
    await open();

    await click('use-spot');

    expect(api['getSpotRate']).toHaveBeenCalledWith('EUR', 'CHF', 'SNB_BNS');
    expect(fixture.componentInstance['store'].newRate()).toBe(0.9712);
    expect(q('wizard-spot-info')).not.toBeNull();
  });

  it('lets the user go back to the proposed rate after editing it', async () => {
    await open();
    fixture.componentInstance['store'].setRate(0.95);

    await click('use-proposed');

    expect(fixture.componentInstance['store'].newRate()).toBe(0.98);
  });

  it('disables the next step without a rate', async () => {
    await open();
    fixture.componentInstance['store'].setRate(null);
    fixture.detectChanges();

    expect((q('wizard-next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the diff of the affected items on the second step', async () => {
    await open();

    await click('wizard-next');

    expect(api['previewReprice']).toHaveBeenCalledWith('pl-1', {
      new_fx_rate: 0.98,
      preserve_manual_overrides: true,
      proposal_id: null,
    });
    expect(q('wizard-step-2')).not.toBeNull();
    const rows = body().querySelectorAll('[data-test="diff-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('SKU-001');
    expect(rows[0].textContent).toContain('47.85 CHF');
    expect(rows[0].textContent).toContain('49.87 CHF');
    expect(rows[0].textContent).toContain('+4.18 %');
    expect(rows[0].textContent).toContain('FXP.V.REPRICE_ACTION.UPDATE');
  });

  it('highlights the manual overrides and the rows that fall below the minimum margin', async () => {
    await open();
    await click('wizard-next');

    const rows = body().querySelectorAll('[data-test="diff-row"]');
    expect(rows[0].classList.contains('row-override')).toBe(false);
    expect(rows[1].classList.contains('row-override')).toBe(true);
    expect(rows[1].querySelector('[data-test="override-tag"]')).not.toBeNull();
    expect(rows[1].classList.contains('row-breached')).toBe(true);
    expect(rows[1].querySelector('[data-test="row-breach"]')).not.toBeNull();
    expect(rows[1].textContent).toContain('FXP.V.REPRICE_ACTION.KEEP_OVERRIDE');
    expect(q('wizard-breach-warning')).not.toBeNull();
    expect(q('wizard-summary')).not.toBeNull();
  });

  it('asks the diff again when the preserve manual overrides toggle changes', async () => {
    await open();
    await click('wizard-next');
    api['previewReprice'].mockClear();

    fixture.componentInstance['store'].setPreserve(false);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['previewReprice']).toHaveBeenCalledWith('pl-1', {
      new_fx_rate: 0.98,
      preserve_manual_overrides: false,
      proposal_id: null,
    });
  });

  it('applies the repricing with the proposal on the third step and shows the result summary', async () => {
    await open();
    await click('wizard-next');
    await click('wizard-to-confirm');

    expect(q('wizard-step-3')).not.toBeNull();
    expect(text('wizard-confirm-preserve')).toContain('FXP.UI.wizard.confirmPreserve');
    const applied: FxpRepriceResult[] = [];
    fixture.componentInstance.applied.subscribe((value) => applied.push(value));

    await click('wizard-apply');

    expect(api['applyReprice']).toHaveBeenCalledWith('pl-1', {
      new_fx_rate: 0.98,
      preserve_manual_overrides: true,
      proposal_id: 'pr-1',
    });
    expect(applied).toHaveLength(1);
    expect(q('wizard-result')).not.toBeNull();
    expect(q('wizard-apply')).toBeNull();
  });

  it('shows the refusal of the API on the confirmation and does not report the repricing as applied', async () => {
    api['applyReprice'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'proposal_not_pending', detail: 'Already handled' },
          }),
      ),
    );
    await open();
    await click('wizard-next');
    await click('wizard-to-confirm');
    const applied: FxpRepriceResult[] = [];
    fixture.componentInstance.applied.subscribe((value) => applied.push(value));

    await click('wizard-apply');

    expect(applied).toHaveLength(0);
    expect(q('wizard-result')).toBeNull();
    expect(q('feedback')).not.toBeNull();
    expect(body().textContent).toContain('Already handled');
  });

  it('closes and forgets the state', async () => {
    await open();
    await click('wizard-cancel');

    expect(fixture.componentInstance.visible()).toBe(false);
    expect(fixture.componentInstance['store'].list()).toBeNull();
  });

  it('starts on the pegged rate for a list without a proposal', async () => {
    await open(priceList());

    expect(fixture.componentInstance['store'].newRate()).toBe(0.94);
    expect(q('wizard-reference')).toBeNull();
  });
});
