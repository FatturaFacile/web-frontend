import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { EffectFormDrawerComponent } from './effect-form-drawer.component';
import { PortfolioStore } from './portfolio.store';

interface FormLike {
  invalid: boolean;
  controls: {
    effect_type: { setValue: (value: string) => void };
    party_id: { setValue: (value: string) => void };
    amount: { setValue: (value: number | null) => void };
  };
  getRawValue: () => Record<string, unknown>;
  patchValue: (value: Record<string, unknown>) => void;
}

interface Internals {
  form: FormLike;
  direction: () => string;
  bill: () => boolean;
  parties: () => unknown[];
  stamp: () => unknown;
  picked: () => Record<string, number>;
  allocated: () => string;
  overAllocated: () => boolean;
  front: () => unknown;
  back: () => unknown;
  beforeFront: (file: unknown) => boolean;
  beforeBack: (file: unknown) => boolean;
  isPicked: (id: string) => boolean;
  toggleReceivable: (row: unknown, checked: boolean) => void;
  togglePayable: (row: unknown, checked: boolean) => void;
  setPicked: (id: string, value: number | null) => void;
  submit: () => Promise<void>;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('EffectFormDrawerComponent', () => {
  const customer = { id: 'c1', company_name: 'Cliente SRL', first_name: null, last_name: null };
  const supplier = { id: 's1', company_name: 'Fornitore SRL', first_name: null, last_name: null };
  const store = {
    customers: signal([customer]),
    suppliers: signal([supplier]),
    receivables: signal<unknown[]>([]),
    supplierItems: signal<unknown[]>([]),
    saving: signal(false),
    loadReceivables: vi.fn(),
    loadSupplierItems: vi.fn(),
    calculateStamp: vi.fn(),
    register: vi.fn(),
    uploadScan: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };

  const create = async () => {
    const fixture = TestBed.createComponent(EffectFormDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await flush();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  const fillActive = (component: Internals): void => {
    component.form.controls.party_id.setValue('c1');
    component.form.patchValue({ effect_number: ' RB-1 ', amount: 100, due_date: '2027-06-30', issue_date: '2027-05-01' });
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.saving.set(false);
    store.loadReceivables.mockResolvedValue(undefined);
    store.loadSupplierItems.mockResolvedValue(undefined);
    store.calculateStamp.mockResolvedValue({ expected: '1.20', status: 'REGOLARE' });
    store.register.mockResolvedValue({ outcome: BP_OK, effect: { id: 'new' } });
    store.uploadScan.mockResolvedValue(BP_OK);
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

  it('starts as a receivable promissory note for a customer with an empty form', async () => {
    const { component } = await create();

    expect(component.direction()).toBe('ATTIVO');
    expect(component.bill()).toBe(true);
    expect(component.parties()).toEqual([customer]);
    expect(component.form.getRawValue()).toMatchObject({ effect_type: 'PAGHERO', effect_number: '', party_id: '', amount: null, currency: 'EUR', value_days: 0 });
    expect(component.form.invalid).toBe(true);
  });

  it('switches to suppliers for a payable bill and to no stamp for a check', async () => {
    const { component } = await create();

    component.form.controls.effect_type.setValue('CAMBIALE_PASSIVA');
    expect(component.direction()).toBe('PASSIVO');
    expect(component.parties()).toEqual([supplier]);

    component.form.controls.effect_type.setValue('ASSEGNO_BANCARIO');
    expect(component.direction()).toBe('ATTIVO');
    expect(component.bill()).toBe(false);
  });

  it('loads the open items of the party of the right direction', async () => {
    const { component } = await create();

    component.form.controls.party_id.setValue('c1');
    expect(store.loadReceivables).toHaveBeenLastCalledWith('c1');

    component.form.controls.effect_type.setValue('CAMBIALE_PASSIVA');
    component.form.controls.party_id.setValue('s1');
    expect(store.loadSupplierItems).toHaveBeenLastCalledWith('s1');
  });

  it('calculates the stamp duty for a bill with an amount and none for a check', async () => {
    const { component } = await create();

    component.form.controls.amount.setValue(250);
    await flush();
    expect(store.calculateStamp).toHaveBeenLastCalledWith(expect.objectContaining({ effect_type: 'PAGHERO', amount: 250 }));
    expect(component.stamp()).toEqual({ expected: '1.20', status: 'REGOLARE' });

    component.form.controls.effect_type.setValue('ASSEGNO_CIRCOLARE');
    await flush();
    expect(component.stamp()).toBeNull();
  });

  it('validates the Italian and Swiss bank codes', async () => {
    const { component } = await create();

    component.form.patchValue({ abi: '123' });
    expect(component.form.invalid).toBe(true);

    component.form.patchValue({ abi: '03069', cab: '12345', swiss_iid: '123' });
    const validCodes = component.form.getRawValue();
    expect(validCodes['abi']).toBe('03069');

    component.form.patchValue({ swiss_iid: '12' });
    expect(component.form.invalid).toBe(true);
  });

  it('keeps the scans chosen without uploading them', async () => {
    const { component } = await create();
    const front = { name: 'front.pdf' };

    expect(component.beforeFront(front)).toBe(false);
    expect(component.beforeBack({ name: 'back.pdf' })).toBe(false);

    expect(component.front()).toBe(front);
    expect(component.back()).toEqual({ name: 'back.pdf' });
  });

  it('proposes the rest of the amount when an item is ticked, capped to its open balance', async () => {
    const { component } = await create();
    component.form.patchValue({ amount: 100 });

    component.toggleReceivable({ installment_id: 'i1', open_amount: '70.00' }, true);
    expect(component.picked()).toEqual({ i1: 70 });
    expect(component.isPicked('i1')).toBe(true);

    component.toggleReceivable({ installment_id: 'i2', open_amount: '60.00' }, true);
    expect(component.picked()).toEqual({ i1: 70, i2: 30 });
    expect(component.allocated()).toBe('100.00');
    expect(component.overAllocated()).toBe(false);

    component.toggleReceivable({ installment_id: 'i1', open_amount: '70.00' }, false);
    expect(component.picked()).toEqual({ i2: 30 });
    expect(component.isPicked('i1')).toBe(false);
  });

  it('flags an allocation above the amount and never accepts a negative one', async () => {
    const { component } = await create();
    component.form.patchValue({ amount: 50 });

    component.setPicked('i1', 80);
    expect(component.overAllocated()).toBe(true);

    component.setPicked('i1', -3);
    expect(component.picked()).toEqual({ i1: 0 });
    expect(component.overAllocated()).toBe(false);
  });

  it('clears the picked items when the party changes', async () => {
    const { component } = await create();
    component.form.patchValue({ amount: 100 });
    component.togglePayable({ ap_open_item_id: 'a1', open_amount: '40.00' }, true);

    component.form.controls.party_id.setValue('c1');

    expect(component.picked()).toEqual({});
  });

  it('registers a receivable for a customer with the picked installments and trimmed fields', async () => {
    const { fixture, component } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fillActive(component);
    component.toggleReceivable({ installment_id: 'i1', open_amount: '100.00' }, true);

    await component.submit();

    const payload = store.register.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ effect_type: 'PAGHERO', effect_number: 'RB-1', amount: 100, customer_id: 'c1', iban: null, notes: null, allocations: [{ invoice_installment_id: 'i1', amount: 100 }] });
    expect(payload).not.toHaveProperty('supplier_id');
    expect(message.success).toHaveBeenCalledWith('portfolio.message.registered');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('registers a payable bill for a supplier with its open items and no stamp declaration for a check', async () => {
    const { component } = await create();
    component.form.controls.effect_type.setValue('CAMBIALE_PASSIVA');
    component.form.controls.party_id.setValue('s1');
    component.form.patchValue({ effect_number: 'CP-1', amount: 80, stamp_duty_declared: 1.2 });
    component.togglePayable({ ap_open_item_id: 'a1', open_amount: '80.00' }, true);

    await component.submit();

    const payable = store.register.mock.calls[0][0] as Record<string, unknown>;
    expect(payable).toMatchObject({ supplier_id: 's1', stamp_duty_declared: 1.2, allocations: [{ ap_open_item_id: 'a1', amount: 80 }] });
    expect(payable).not.toHaveProperty('customer_id');

    component.form.controls.effect_type.setValue('ASSEGNO_BANCARIO');
    component.form.controls.party_id.setValue('c1');
    component.form.patchValue({ effect_number: 'AB-1', amount: 80, stamp_duty_declared: 1.2 });
    await component.submit();

    expect(store.register.mock.calls[1][0]).toMatchObject({ stamp_duty_declared: null });
  });

  it('uploads the chosen scans after the registration and then closes', async () => {
    const { fixture, component } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fillActive(component);
    const front = new File(['f'], 'front.pdf');
    const back = new File(['b'], 'back.pdf');
    component.beforeFront({ originFileObj: front });
    component.beforeBack(back);

    await component.submit();

    expect(store.uploadScan).toHaveBeenCalledWith('new', 'FRONT', front);
    expect(store.uploadScan).toHaveBeenCalledWith('new', 'BACK', back);
    expect(closed).toHaveBeenCalledOnce();
  });

  it('does not upload anything or close when the registration is refused', async () => {
    store.register.mockResolvedValue({ outcome: { ok: false, errorKey: 'portfolio.error.duplicate_effect', detail: null, errors: {}, context: {} }, effect: null });
    const { fixture, component } = await create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fillActive(component);
    component.beforeFront(new File(['f'], 'front.pdf'));

    await component.submit();

    expect(message.error).toHaveBeenCalledWith('portfolio.error.duplicate_effect');
    expect(store.uploadScan).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  it('resets the form every time it is shown again', async () => {
    const { fixture, component } = await create();
    fillActive(component);

    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();

    expect(component.form.getRawValue()).toMatchObject({ effect_number: '', party_id: '', amount: null });
    expect(component.picked()).toEqual({});
  });
});
