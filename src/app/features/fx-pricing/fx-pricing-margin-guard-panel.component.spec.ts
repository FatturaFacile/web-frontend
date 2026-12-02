import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CoreDocumentLine, FxPricingApiService, I18nService } from '@core';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FxMarginGuardPanelComponent } from './fx-pricing-margin-guard-panel.component';
import {
  blockedDocument,
  dictionary,
  marginDocument,
  translateSpy,
  wrap,
} from './fx-pricing.testing';
import { FxPricingGuardStore, FxPricingLookupStore } from './fx-pricing.stores';

const lines: CoreDocumentLine[] = [
  {
    id: 'l-1',
    description: 'Espresso machine',
    quantity: '2',
    unit_price: '47.85',
    tax_rate: '8.1',
  },
  {
    id: 'l-2',
    description: 'Custom service',
    quantity: '1',
    unit_price: '300.00',
    tax_rate: '8.1',
  },
];

describe('FxMarginGuardPanelComponent', () => {
  let fixture: ComponentFixture<FxMarginGuardPanelComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const root = () => fixture.nativeElement as HTMLElement;
  const body = () => document.body;
  const q = (key: string) => root().querySelector<HTMLElement>(`[data-test="${key}"]`);
  const rows = () => Array.from(root().querySelectorAll<HTMLElement>('[data-test="guard-row"]'));
  const component = () =>
    fixture.componentInstance as unknown as {
      reason: { set: (value: string) => void };
      reasonOk: () => boolean;
      unlock: () => Promise<void>;
    };

  async function setup(
    options: { approver?: boolean; document?: ReturnType<typeof blockedDocument> } = {},
  ): Promise<void> {
    api['getDictionary'].mockReturnValue(
      wrap(dictionary({ permissions: { approve_margin_override: options.approver ?? false } })),
    );
    api['evaluateDocument'].mockReturnValue(wrap(options.document ?? blockedDocument()));
    TestBed.inject(FxPricingLookupStore);

    fixture = TestBed.createComponent(FxMarginGuardPanelComponent);
    fixture.componentRef.setInput('documentType', 'QUOTE');
    fixture.componentRef.setInput('documentId', 'q-1');
    fixture.componentRef.setInput('lines', lines);
    fixture.componentRef.setInput('refreshKey', 'v1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = { getDictionary: vi.fn(), evaluateDocument: vi.fn(), unlockDocument: vi.fn() };

    TestBed.configureTestingModule({
      imports: [FxMarginGuardPanelComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        // The host (the quote or the order screen) provides the store, the panel injects it.
        FxPricingGuardStore,
        { provide: FxPricingApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('evaluates the stored document after the load', async () => {
    await setup();

    expect(api['evaluateDocument']).toHaveBeenCalledWith('QUOTE', 'q-1');
    expect(rows()).toHaveLength(2);
  });

  it('highlights the rows below the minimum in soft red with an error tag, and leaves the others plain', async () => {
    await setup({
      document: {
        ...blockedDocument(),
        lines: [
          ...blockedDocument().lines,
          {
            ...blockedDocument().lines[0],
            line_id: 'l-3',
            margin_status: 'OK',
            alert_status: null,
          },
        ],
      },
    });

    const [breached, unavailable, ok] = rows();
    expect(breached.classList.contains('row-breached')).toBe(true);
    expect(breached.dataset['status']).toBe('BREACHED');
    expect(breached.querySelector('[data-test="guard-tag-BREACHED"]')?.className).toContain(
      'ant-tag-error',
    );
    expect(breached.textContent).toContain('Espresso machine');
    expect(breached.textContent).toContain('4.10 %');
    expect(breached.textContent).toContain('12.00 %');
    expect(unavailable.classList.contains('row-breached')).toBe(false);
    expect(ok.classList.contains('row-breached')).toBe(false);
  });

  it('shows a line without a margin with a neutral tag and the reason', async () => {
    await setup();

    const unavailable = rows()[1];
    expect(
      unavailable.querySelector('[data-test="guard-tag-UNAVAILABLE"]')?.className,
    ).not.toContain('ant-tag-error');
    expect(unavailable.querySelector('[data-test="guard-reason"]')?.textContent).toContain(
      'FXP.V.NO_MARGIN_REASON.no_cost',
    );
    expect(unavailable.textContent).toContain('Custom service');
  });

  it('explains that the document is blocked and that a manager has to unlock it', async () => {
    await setup({ approver: false });

    expect(q('guard-alert')).not.toBeNull();
    expect(q('guard-alert')?.textContent).toContain('FXP.UI.guard.blockedTitle');
    expect(q('guard-text')?.textContent).toContain('FXP.UI.guard.managerRequired');
    expect(q('open-unlock')).toBeNull();
    expect(TestBed.inject(FxPricingGuardStore).blocked()).toBe(true);
  });

  it('offers the manager unlock to a user who may approve margin overrides', async () => {
    await setup({ approver: true });

    expect(q('guard-text')?.textContent).toContain('FXP.UI.guard.blockedManager');
    expect(q('open-unlock')).not.toBeNull();
  });

  it('shows no alert when every line is on target', async () => {
    await setup({ document: marginDocument() });

    expect(q('guard-alert')).toBeNull();
    expect(TestBed.inject(FxPricingGuardStore).blocked()).toBe(false);
    expect(rows()[0].classList.contains('row-breached')).toBe(false);
  });

  it('requires a reason of the length of the dictionary default before the manager can unlock', async () => {
    await setup({ approver: true });
    q('open-unlock')?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    component().reason.set('too short');
    expect(component().reasonOk()).toBe(false);
    component().reason.set('Strategic customer, approved by the board');
    expect(component().reasonOk()).toBe(true);
  });

  it('does not call the API for a reason that is too short', async () => {
    await setup({ approver: true });
    component().reason.set('short');

    await component().unlock();

    expect(api['unlockDocument']).not.toHaveBeenCalled();
  });

  it('unlocks the whole document with the reason, evaluates it again and tells the host', async () => {
    api['unlockDocument'].mockReturnValue(wrap({ unlocked: 1, alerts: [] }));
    await setup({ approver: true });
    api['evaluateDocument'].mockReturnValue(wrap(marginDocument()));
    const unlocked = vi.fn();
    fixture.componentInstance.unlocked.subscribe(unlocked);
    component().reason.set('Strategic customer, approved by the board');

    await component().unlock();
    fixture.detectChanges();

    expect(api['unlockDocument']).toHaveBeenCalledWith(
      'QUOTE',
      'q-1',
      'Strategic customer, approved by the board',
    );
    expect(api['evaluateDocument']).toHaveBeenCalledTimes(2);
    expect(unlocked).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(FxPricingGuardStore).blocked()).toBe(false);
    expect(q('guard-alert')).toBeNull();
    expect(root().textContent).toContain('FXP.UI.guard.unlocked');
  });

  it('keeps the document blocked and shows the refusal when the unlock is refused', async () => {
    api['unlockDocument'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: { code: 'forbidden', detail: 'You may not unlock margins' },
          }),
      ),
    );
    await setup({ approver: true });
    q('open-unlock')?.click();
    fixture.detectChanges();
    component().reason.set('Strategic customer, approved by the board');

    await component().unlock();
    fixture.detectChanges();

    expect(TestBed.inject(FxPricingGuardStore).blocked()).toBe(true);
    expect(body().textContent).toContain('You may not unlock margins');
  });

  it('evaluates the document again when it was saved (the refresh key changes)', async () => {
    await setup();
    api['evaluateDocument'].mockClear();

    fixture.componentRef.setInput('refreshKey', 'v2');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(api['evaluateDocument']).toHaveBeenCalledWith('QUOTE', 'q-1');
  });

  it('shows nothing when the margin guard is not available to the user', async () => {
    api['evaluateDocument'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'forbidden' } })),
    );
    api['getDictionary'].mockReturnValue(wrap(dictionary()));
    fixture = TestBed.createComponent(FxMarginGuardPanelComponent);
    fixture.componentRef.setInput('documentType', 'SALES_ORDER');
    fixture.componentRef.setInput('documentId', 'o-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(q('margin-guard')).toBeNull();
    expect(TestBed.inject(FxPricingGuardStore).blocked()).toBe(false);
  });
});
