import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { PortfolioStore } from './portfolio.store';
import { SettleModalComponent } from './settle-modal.component';

interface Internals {
  form: {
    invalid: boolean;
    getRawValue: () => { bank_account_id: string; settled_at: string; notes: string };
    patchValue: (value: Record<string, string>) => void;
  };
  submit: () => Promise<void>;
}

describe('SettleModalComponent', () => {
  const store = {
    saving: signal(false),
    banks: signal([{ id: 'b1', bank_name: 'Bank', iban: 'IT60X0542811101000000123456' }]),
    settle: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const effect = {
    id: 'e1',
    protocol_number: 'P-1',
    effect_number: 'E-1',
    amount: '120.00',
    currency: 'EUR',
    direction: 'ATTIVO',
    status: 'IN_PORTAFOGLIO',
    bank_account_id: 'b1',
  };

  const create = (visible = true) => {
    const fixture = TestBed.createComponent(SettleModalComponent);
    fixture.componentRef.setInput('effect', effect);
    fixture.componentRef.setInput('visible', visible);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.settle.mockResolvedValue(BP_OK);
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

  it('proposes the bank of the effect and today when it opens', () => {
    const { component } = create();

    const value = component.form.getRawValue();

    expect(value.bank_account_id).toBe('b1');
    expect(value.settled_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(value.notes).toBe('');
    expect(component.form.invalid).toBe(false);
  });

  it('needs a bank and a date', () => {
    const { component } = create();

    component.form.patchValue({ bank_account_id: '' });
    expect(component.form.invalid).toBe(true);

    component.form.patchValue({ bank_account_id: 'b1', settled_at: '' });
    expect(component.form.invalid).toBe(true);
  });

  it('settles the effect, sends blank notes as null and closes on success', async () => {
    const { fixture, component } = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    await component.submit();

    expect(store.settle).toHaveBeenCalledWith('e1', {
      bank_account_id: 'b1',
      settled_at: component.form.getRawValue().settled_at,
      notes: null,
    });
    expect(message.success).toHaveBeenCalledWith('portfolio.message.settled');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('keeps the dialog open and shows the refusal when the settlement fails', async () => {
    store.settle.mockResolvedValue({ ok: false, errorKey: 'portfolio.error.closed_period', detail: null, errors: {}, context: {} });
    const { fixture, component } = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    component.form.patchValue({ notes: ' late ' });

    await component.submit();

    expect(store.settle).toHaveBeenCalledWith('e1', expect.objectContaining({ notes: 'late' }));
    expect(message.error).toHaveBeenCalledWith('portfolio.error.closed_period');
    expect(closed).not.toHaveBeenCalled();
  });

  it('resets the form every time it is shown again', () => {
    const { fixture, component } = create();
    component.form.patchValue({ notes: 'draft' });

    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();

    expect(component.form.getRawValue().notes).toBe('');
  });
});
