import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { PortfolioStore } from './portfolio.store';
import { RenewModalComponent } from './renew-modal.component';

interface Internals {
  form: {
    invalid: boolean;
    getRawValue: () => Record<string, unknown>;
    patchValue: (value: Record<string, unknown>) => void;
  };
  figures: () => unknown;
  errorKey: () => string | null;
  needsBank: () => boolean;
  submit: () => Promise<void>;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('RenewModalComponent', () => {
  const store = {
    saving: signal(false),
    banks: signal([{ id: 'b1', bank_name: 'Bank', iban: 'IT60X0542811101000000123456' }]),
    previewRenewal: vi.fn(),
    renew: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const effect = { id: 'e1', protocol_number: 'P-1', effect_number: 'E-1', amount: '100.00', currency: 'EUR', due_date: '2020-01-01' };
  const figures = { balance_amount: '100.00', charges_amount: '0.00', partial_payment_amount: '0.00', residual_amount: '100.00', deferral_days: 30, interest_amount: '0.00', new_amount: '100.00', new_due_date: '2027-04-01', stamp: { status: 'NON_DOVUTO', expected: '0.00' } };

  const create = async (visible = true) => {
    const fixture = TestBed.createComponent(RenewModalComponent);
    fixture.componentRef.setInput('effect', effect);
    fixture.componentRef.setInput('visible', visible);
    fixture.detectChanges();
    await flush();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.previewRenewal.mockResolvedValue({ outcome: BP_OK, figures });
    store.renew.mockResolvedValue({ outcome: BP_OK, result: {} });
    await TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: PortfolioStore, useValue: store },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('previews the renewal as soon as it opens and keeps the figures', async () => {
    const { component } = await create();

    expect(store.previewRenewal).toHaveBeenCalledWith('e1', expect.objectContaining({ new_effect_number: null, interest_rate_percentage: 0, partial_payment_amount: 0, bank_account_id: null }));
    expect(component.figures()).toEqual(figures);
    expect(component.errorKey()).toBeNull();
  });

  it('proposes the new maturity 30 days after today when the effect is already due', async () => {
    const { component } = await create();

    const due = String(component.form.getRawValue()['new_due_date']);
    const days = (new Date(`${due}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000;

    expect(Math.round(days)).toBe(30);
  });

  it('does not preview while it is hidden', async () => {
    await create(false);

    expect(store.previewRenewal).not.toHaveBeenCalled();
  });

  it('recalculates the figures when the form changes and shows the refusal of the preview', async () => {
    const { component } = await create();
    store.previewRenewal.mockResolvedValue({ outcome: { ok: false, errorKey: 'portfolio.error.not_renewable', detail: null, errors: {}, context: {} }, figures: null });

    component.form.patchValue({ interest_rate_percentage: 4 });
    await flush();

    expect(store.previewRenewal).toHaveBeenLastCalledWith('e1', expect.objectContaining({ interest_rate_percentage: 4 }));
    expect(component.figures()).toBeNull();
    expect(component.errorKey()).toBe('portfolio.error.not_renewable');
  });

  it('does not preview an invalid form', async () => {
    const { component } = await create();
    store.previewRenewal.mockClear();

    component.form.patchValue({ new_due_date: '' });
    await flush();

    expect(component.form.invalid).toBe(true);
    expect(store.previewRenewal).not.toHaveBeenCalled();
  });

  it('asks for the bank only when a payment on account is made', async () => {
    const { component } = await create();

    expect(component.needsBank()).toBe(false);

    component.form.patchValue({ partial_payment_amount: 20 });
    expect(component.needsBank()).toBe(true);

    component.form.patchValue({ bank_account_id: 'b1' });
    expect(component.needsBank()).toBe(false);
  });

  it('renews with the form as payload and closes on success', async () => {
    const { fixture, component } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    component.form.patchValue({ new_effect_number: ' R-2 ', partial_payment_amount: 10, bank_account_id: 'b1', stamp_duty_declared: 1.5 });
    await flush();

    await component.submit();

    expect(store.renew).toHaveBeenCalledWith('e1', expect.objectContaining({ new_effect_number: 'R-2', partial_payment_amount: 10, bank_account_id: 'b1', stamp_duty_declared: 1.5 }));
    expect(message.success).toHaveBeenCalledWith('portfolio.message.renewed');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('keeps the dialog open and shows the refusal when the renewal fails', async () => {
    store.renew.mockResolvedValue({ outcome: { ok: false, errorKey: 'portfolio.error.already_renewed', detail: null, errors: {}, context: {} }, result: null });
    const { fixture, component } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    await component.submit();

    expect(message.error).toHaveBeenCalledWith('portfolio.error.already_renewed');
    expect(closed).not.toHaveBeenCalled();
  });
});
