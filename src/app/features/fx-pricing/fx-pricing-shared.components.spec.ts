import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FxpPriceList, I18nService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import {
  FxBreachBannerComponent,
  FxCorridorTagComponent,
  FxMarginBreakdownComponent,
  FxPricingFeedbackComponent,
} from './fx-pricing-shared.components';
import { breachedList, margin, marginLine, priceList, translateSpy } from './fx-pricing.testing';

describe('fx pricing shared components', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  describe('FxBreachBannerComponent', () => {
    let fixture: ComponentFixture<FxBreachBannerComponent>;
    const root = () => fixture.nativeElement as HTMLElement;
    const q = (key: string) => root().querySelector<HTMLElement>(`[data-test="${key}"]`);

    function create(list: FxpPriceList, canWrite = true): void {
      fixture = TestBed.createComponent(FxBreachBannerComponent);
      fixture.componentRef.setInput('list', list);
      fixture.componentRef.setInput('canWrite', canWrite);
      fixture.detectChanges();
    }

    it('shows nothing for a list without a pending proposal', () => {
      create(priceList());

      expect(q('breach-banner')).toBeNull();
    });

    it('shows the days outside the corridor, the deviation, the reference, the spot and the proposed rate', () => {
      create(breachedList());

      expect(q('breach-banner')).not.toBeNull();
      expect(q('banner-days')?.textContent).toBe('4');
      expect(q('banner-deviation')?.textContent).toContain('+4.2553 %');
      expect(q('banner-reference')?.textContent).toContain('0.9400');
      expect(q('banner-spot')?.textContent).toContain('0.9800');
      expect(q('banner-proposed')?.textContent).toContain('0.9800');
    });

    it('uses the text of the lower bound when the rate fell under the corridor', () => {
      const list = breachedList();
      create({ ...list, corridor: { ...list.corridor!, last_breach_direction: 'BELOW_LOWER' } });

      expect(root().textContent).toContain('FXP.UI.banner.textBelow');
      expect(root().textContent).not.toContain('FXP.UI.banner.textAbove');
    });

    it('opens the guided repricing with the list', () => {
      const list = breachedList();
      create(list);
      const reprice = vi.fn();
      fixture.componentInstance.reprice.subscribe(reprice);

      q('banner-reprice')?.click();

      expect(reprice).toHaveBeenCalledWith(list);
    });

    it('dismisses the proposal after the confirmation', async () => {
      create(breachedList());
      const dismiss = vi.fn();
      fixture.componentInstance.dismiss.subscribe(dismiss);

      q('banner-dismiss')?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      document.body.querySelector<HTMLElement>('.ant-popover button.ant-btn-primary')?.click();
      fixture.detectChanges();

      expect(dismiss).toHaveBeenCalledWith('pr-1');
    });

    it('hides the actions from a user who cannot write', () => {
      create(breachedList(), false);

      expect(q('banner-reprice')).toBeNull();
      expect(q('banner-dismiss')).toBeNull();
      expect(q('breach-banner')).not.toBeNull();
    });
  });

  describe('FxCorridorTagComponent', () => {
    it('colours the statuses green, orange and red with their dictionary label', () => {
      const expected = {
        IN_CORRIDOR: 'ant-tag-green',
        WARNING: 'ant-tag-orange',
        BREACH_PROPOSAL_READY: 'ant-tag-red',
      } as const;

      for (const [status, css] of Object.entries(expected)) {
        const fixture = TestBed.createComponent(FxCorridorTagComponent);
        fixture.componentRef.setInput('status', status);
        fixture.detectChanges();
        const tag = (fixture.nativeElement as HTMLElement).querySelector(
          '[data-test="corridor-tag"]',
        );

        expect(tag?.className, status).toContain(css);
        expect(tag?.textContent, status).toContain(`FXP.V.CORRIDOR_STATUS.${status}`);
      }
    });

    it('says there is no corridor when the list has none', () => {
      const fixture = TestBed.createComponent(FxCorridorTagComponent);
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-test="corridor-none"]'),
      ).not.toBeNull();
    });
  });

  describe('FxMarginBreakdownComponent', () => {
    const create = (value: Parameters<typeof margin>[0]) => {
      const fixture = TestBed.createComponent(FxMarginBreakdownComponent);
      fixture.componentRef.setInput('margin', marginLine(value));
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    const text = (root: HTMLElement, key: string) =>
      root.querySelector(`[data-test="${key}"]`)?.textContent?.trim() ?? '';

    it('shows the supplier cost, the spot rate with its date and source, the converted cost and the real margin against the minimum', () => {
      const root = create({});

      expect(text(root, 'breakdown-selling')).toBe('47.85 CHF');
      expect(text(root, 'breakdown-cost')).toBe('30.00 EUR');
      expect(text(root, 'breakdown-rate')).toBe('0.9432');
      expect(root.textContent).toContain('2028-03-04');
      expect(root.textContent).toContain('SNB_BNS');
      expect(text(root, 'breakdown-converted')).toBe('28.296 CHF');
      expect(text(root, 'breakdown-margin')).toBe('40.862 %');
      expect(text(root, 'breakdown-required')).toBe('12.00 %');
      expect(text(root, 'breakdown-source')).toBe('FXP.V.THRESHOLD_SOURCE.PRICE_LIST');
    });

    it('leaves out the spot rate when the cost is already in the currency of the document', () => {
      const root = create({ purchase_currency: 'CHF', spot_fx_rate: null });

      expect(root.querySelector('[data-test="breakdown-rate"]')).toBeNull();
    });

    it('gives the reason of a margin that cannot be calculated', () => {
      const root = create({
        margin_status: 'UNAVAILABLE',
        reason: 'no_rate',
        calculated_margin_pct: null,
      });

      expect(text(root, 'breakdown-reason')).toBe('FXP.V.NO_MARGIN_REASON.no_rate');
    });
  });

  describe('FxPricingFeedbackComponent', () => {
    it('shows the success text key and the refusal of the API', () => {
      const fixture = TestBed.createComponent(FxPricingFeedbackComponent);
      fixture.componentRef.setInput('feedback', {
        type: 'success',
        key: 'FXP.UI.feedback.listSaved',
        outcome: { ok: true, code: null, message: null, context: {} },
      });
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'FXP.UI.feedback.listSaved',
      );

      fixture.componentRef.setInput('feedback', {
        type: 'error',
        key: '',
        outcome: { ok: false, code: 'code_taken', message: 'Code taken', context: {} },
      });
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Code taken');
    });

    it('renders nothing without feedback', () => {
      const fixture = TestBed.createComponent(FxPricingFeedbackComponent);
      fixture.detectChanges();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('[data-test="feedback"]'),
      ).toBeNull();
    });
  });
});
