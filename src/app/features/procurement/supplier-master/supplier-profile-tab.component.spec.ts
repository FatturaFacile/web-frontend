import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { IdentifierCheck, SupplierProfile, ViesResult, ZefixResult } from '@domain/procurement/supplier-master.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { CloudSyncOutline } from '@ant-design/icons-angular/icons';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierDetailStore } from './supplier-detail.store';
import { SupplierProfileTabComponent } from './supplier-profile-tab.component';

const CH_PROFILE: SupplierProfile = {
  id: 'sup-1',
  company_name: 'Helvetia AG',
  master_status: 'qualified',
  currency: 'CHF',
  addresses: [
    {
      address_type: 'headquarters',
      street: 'Bahnhofstrasse 1',
      postal_code: '8001',
      city: 'Zurich',
      province: 'ZH',
      country_code: 'CH',
      is_primary: true,
    },
  ],
  contacts: [
    {
      contact_type: 'commercial',
      name: 'Hans',
      email: 'hans@helvetia.ch',
      phone: '+41440000000',
      job_title: 'Buyer',
      is_primary: true,
    },
  ],
  profile: {
    country_code: 'CH',
    legal_name: 'Helvetia AG',
    trade_name: 'Helvetia',
    supplier_type: 'goods',
    uid_number: 'CHE-123.456.789',
    ch_vat_liable: true,
    ch_vat_rate: 8.1,
    iban: 'CH9300762011623852957',
    qr_reference_type: null,
    zefix_verified_at: '2026-01-01T00:00:00Z',
  },
} as unknown as SupplierProfile;

describe('SupplierProfileTabComponent', () => {
  let fixture: ComponentFixture<SupplierProfileTabComponent>;
  let component: SupplierProfileTabComponent;
  let profileSig: ReturnType<typeof signal<SupplierProfile | null>>;
  let fieldErrorsSig: ReturnType<typeof signal<Record<string, string[]>>>;
  let errorSig: ReturnType<typeof signal<string | null>>;
  let forbiddenSig: ReturnType<typeof signal<boolean>>;
  let storeMock: {
    profile: typeof profileSig;
    fieldErrors: typeof fieldErrorsSig;
    error: typeof errorSig;
    forbidden: typeof forbiddenSig;
    busy: ReturnType<typeof signal<Record<string, boolean>>>;
    supplierId: ReturnType<typeof signal<string | null>>;
    clearError: ReturnType<typeof vi.fn>;
    saveProfile: ReturnType<typeof vi.fn>;
  };
  let apiMock: {
    validateIdentifier: ReturnType<typeof vi.fn>;
    zefix: ReturnType<typeof vi.fn>;
    vies: ReturnType<typeof vi.fn>;
  };
  let messageMock: {
    warning: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    profileSig = signal<SupplierProfile | null>(null);
    fieldErrorsSig = signal<Record<string, string[]>>({});
    errorSig = signal<string | null>(null);
    forbiddenSig = signal(false);

    storeMock = {
      profile: profileSig,
      fieldErrors: fieldErrorsSig,
      error: errorSig,
      forbidden: forbiddenSig,
      busy: signal<Record<string, boolean>>({}),
      supplierId: signal<string | null>('sup-1'),
      clearError: vi.fn(),
      saveProfile: vi.fn((_input, onSuccess: () => void) => onSuccess()),
    };
    apiMock = {
      validateIdentifier: vi.fn().mockReturnValue(of<IdentifierCheck>({ valid: true, normalized: 'CH9300762011623852957', is_qr_iban: true, clearing_number: '00762' } as IdentifierCheck)),
      zefix: vi.fn(),
      vies: vi.fn(),
    };
    messageMock = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupplierProfileTabComponent],
      providers: [
        provideNzIcons([...icons, CloudSyncOutline]),
        { provide: SupplierDetailStore, useValue: storeMock },
        { provide: SupplierMasterApiService, useValue: apiMock },
        { provide: NzMessageService, useValue: messageMock },
        { provide: I18nService, useValue: { currentLanguage: signal('en'), translate: (k: string) => k } },
      ],
    });

    fixture = TestBed.createComponent(SupplierProfileTabComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('applies profile from store, supports reset, addresses, and contacts', () => {
    profileSig.set(CH_PROFILE);
    fixture.detectChanges();

    const p = component as unknown as {
      form: { controls: Record<string, { value: unknown; setValue: (v: unknown) => void }>; dirty: boolean };
      addresses: { length: number; at: (i: number) => { controls: { is_primary: { value: boolean } } } };
      contacts: { length: number; at: (i: number) => { controls: { is_primary: { value: boolean } } } };
      addAddress: () => void;
      removeAddress: (i: number) => void;
      primaryAddress: (i: number, checked: boolean) => void;
      addContact: () => void;
      removeContact: (i: number) => void;
      primaryContact: (i: number, checked: boolean) => void;
      reset: () => void;
    };

    expect(p.form.controls['legal_name'].value).toBe('Helvetia AG');
    expect(p.addresses.length).toBe(1);
    expect(p.contacts.length).toBe(1);

    p.addAddress();
    expect(p.addresses.length).toBe(2);
    p.primaryAddress(1, false); // early return
    p.primaryAddress(1, true);
    expect(p.addresses.at(0).controls.is_primary.value).toBe(false);
    p.removeAddress(1);
    expect(p.addresses.length).toBe(1);

    p.addContact();
    expect(p.contacts.length).toBe(2);
    p.primaryContact(1, false); // early return
    p.primaryContact(1, true);
    expect(p.contacts.at(0).controls.is_primary.value).toBe(false);
    p.removeContact(1);
    expect(p.contacts.length).toBe(1);

    p.form.controls['legal_name'].setValue('Modified');
    p.reset();
    expect(p.form.controls['legal_name'].value).toBe('Helvetia AG');
    expect(storeMock.clearError).toHaveBeenCalled();
  });

  it('validates CH vs IT country rules, withholding, pension fund, and tips', () => {
    const p = component as unknown as {
      form: { controls: Record<string, { value: unknown; setValue: (v: unknown) => void; markAsTouched: () => void }> };
      tip: (path: string) => string;
      withholdingExample: () => number | null;
      save: () => void;
    };

    // CH: uid_number required
    p.form.controls['legal_name'].setValue('');
    p.save();
    expect(messageMock.error).toHaveBeenCalledWith('supplier_master.profile.invalid');
    expect(p.tip('legal_name')).toBe('supplier_master.validation.required');
    expect(p.tip('non_existent')).toBe('');

    // Switch to IT: partita_iva or codice_fiscale required, withholding & pension
    p.form.controls['country_code'].setValue('IT');
    fixture.detectChanges();
    expect(p.tip('partita_iva')).toBe('supplier_master.validation.required');

    p.form.controls['codice_fiscale'].setValue('RSSMRA80A01H501U');
    expect(p.tip('partita_iva')).toBe('');

    p.form.controls['withholding_enabled'].setValue(true);
    p.form.controls['withholding_rate'].setValue(20);
    p.form.controls['withholding_taxable_base_percent'].setValue(100);
    expect(p.withholdingExample()).toBe(200);
    expect(p.tip('withholding_reason_code')).toBe('supplier_master.validation.required');

    p.form.controls['pension_fund_enabled'].setValue(true);
    expect(p.tip('pension_fund_type')).toBe('supplier_master.validation.required');

    p.form.controls['pec_email'].setValue('not-an-email');
    expect(p.tip('pec_email')).toBe('supplier_master.validation.email');

    p.form.controls['bic'].setValue('BAD');
    expect(p.tip('bic')).toBe('supplier_master.validation.format');

    p.form.controls['lead_time_days'].setValue(-1);
    expect(p.tip('lead_time_days')).toBe('supplier_master.validation.range');

    p.form.controls['legal_name'].setValue('Valid Name');
    (p.form.controls['legal_name'] as unknown as { setErrors: (e: Record<string, unknown>) => void }).setErrors({
      serverError: 'server_taken',
    });
    expect(p.tip('legal_name')).toBe('server_taken');
  });

  it('performs debounced live identifier check and auto-fills QR reference and clearing number', () => {
    const p = component as unknown as {
      form: { controls: Record<string, { value: unknown; setValue: (v: unknown) => void }> };
      check: (t: string) => IdentifierCheck | null;
      checkMessage: (r: IdentifierCheck) => string;
      qrMismatch: () => boolean;
    };

    p.form.controls['iban'].setValue('CH9300762011623852957');
    vi.advanceTimersByTime(450);

    expect(apiMock.validateIdentifier).toHaveBeenCalledWith('iban', 'CH9300762011623852957');
    expect(p.check('iban')?.valid).toBe(true);
    expect(p.form.controls['qr_reference_type'].value).toBe('QRR');
    expect(p.form.controls['clearing_number'].value).toBe('00762');
    expect(p.qrMismatch()).toBe(false);

    // Clear identifier -> removes check
    p.form.controls['iban'].setValue('  ');
    vi.advanceTimersByTime(450);
    expect(p.check('iban')).toBeNull();

    // Error from API -> gracefully null
    apiMock.validateIdentifier.mockReturnValueOnce(throwError(() => new Error('Net')));
    p.form.controls['uid_number'].setValue('CHE-999');
    vi.advanceTimersByTime(450);
    expect(p.check('uid')).toBeNull();
    expect(p.checkMessage({ valid: false, message_key: 'bad.uid' } as IdentifierCheck)).toBe('bad.uid');
    expect(p.checkMessage({ valid: false } as IdentifierCheck)).toBe('');
  });

  it('verifies Zefix and VIES and saves valid profile', () => {
    const p = component as unknown as {
      form: { controls: Record<string, { value: unknown; setValue: (v: unknown) => void }> };
      verifyZefix: () => void;
      verifyVies: () => void;
      applyVies: (r: ViesResult) => void;
      save: () => void;
      zefix: () => ZefixResult | null;
      vies: () => ViesResult | null;
    };

    // Zefix missing input
    p.form.controls['uid_number'].setValue('');
    p.form.controls['legal_name'].setValue('AB');
    p.verifyZefix();
    expect(messageMock.warning).toHaveBeenCalledWith('supplier_master.lookup.needUid');

    // Zefix success
    const zefixRes: ZefixResult = {
      status: 'ok',
      formal_valid: true,
      company: { name: 'Zefix GmbH', uid: 'CHE-111.222.333', legal_seat: 'Bern', legal_form: 'GmbH', active: true },
      candidates: [],
      source: 'zefix',
    } as unknown as ZefixResult;
    apiMock.zefix.mockReturnValueOnce(of(zefixRes));
    p.form.controls['uid_number'].setValue('CHE-111.222.333');
    p.verifyZefix();
    expect(p.form.controls['legal_name'].value).toBe('Zefix GmbH');
    expect(p.form.controls['legal_seat'].value).toBe('Bern');

    // Zefix error -> unavailable
    apiMock.zefix.mockReturnValueOnce(throwError(() => new Error('Down')));
    p.verifyZefix();
    expect(p.zefix()?.status).toBe('unavailable');

    // VIES missing VAT
    p.form.controls['country_code'].setValue('IT');
    p.form.controls['partita_iva'].setValue('');
    p.verifyVies();
    expect(messageMock.warning).toHaveBeenCalledWith('supplier_master.lookup.needVat');

    // VIES success & apply
    const viesRes: ViesResult = {
      status: 'ok',
      formal_valid: true,
      valid: true,
      name: 'Italia Srl',
      address: 'Via Roma 1',
      country_code: 'IT',
      vat_number: '12345678901',
      checked_at: '2026-01-01',
      source: 'vies',
    } as unknown as ViesResult;
    apiMock.vies.mockReturnValueOnce(of(viesRes));
    p.form.controls['partita_iva'].setValue('IT12345678901');
    p.verifyVies();
    expect(p.vies()?.valid).toBe(true);
    p.applyVies(viesRes);
    expect(p.form.controls['legal_name'].value).toBe('Italia Srl');

    // VIES error -> unavailable
    apiMock.vies.mockReturnValueOnce(throwError(() => new Error('Down')));
    p.verifyVies();
    expect(p.vies()?.status).toBe('unavailable');

    // Save valid IT profile
    p.save();
    expect(storeMock.saveProfile).toHaveBeenCalled();
    expect(messageMock.success).toHaveBeenCalledWith('supplier_master.profile.saved');
  });

  it('renders error/forbidden alerts, zefix candidates, invalid checks, and length tip', () => {
    const p = component as unknown as {
      form: { controls: Record<string, { value: unknown; setValue: (v: unknown) => void }> };
      tip: (path: string) => string;
      checks: { set: (v: Record<string, IdentifierCheck>) => void };
      zefix: { set: (v: ZefixResult | null) => void };
      vies: { set: (v: ViesResult | null) => void };
    };

    errorSig.set('Save failed');
    forbiddenSig.set(true);
    fixture.detectChanges();
    forbiddenSig.set(false);
    fixture.detectChanges();

    p.form.controls['currency'].setValue('A'); // minlength
    expect(p.tip('currency')).toBe('supplier_master.validation.length');

    // Multiple Zefix candidates & inactive company
    p.zefix.set({
      status: 'ambiguous',
      formal_valid: true,
      company: { name: 'Co 1', uid: 'CHE-1', legal_seat: 'Zurich', legal_form: 'AG', active: false },
      candidates: [
        { name: 'Co 1', uid: 'CHE-1', legal_seat: 'Zurich', legal_form: 'AG', active: false },
        { name: 'Co 2', uid: 'CHE-2', legal_seat: 'Bern', legal_form: 'GmbH', active: true },
      ],
      source: 'zefix',
    } as unknown as ZefixResult);
    p.checks.set({
      uid: { valid: false, message_key: 'bad.uid' } as IdentifierCheck,
      iban: { valid: false, message_key: 'bad.iban' } as IdentifierCheck,
    });
    fixture.detectChanges();

    // IT section checks & invalid VIES
    p.form.controls['country_code'].setValue('IT');
    p.checks.set({
      partita_iva: { valid: false, message_key: 'bad.vat' } as IdentifierCheck,
      codice_fiscale: { valid: false, message_key: 'bad.cf' } as IdentifierCheck,
      sdi_code: { valid: false, message_key: 'bad.sdi' } as IdentifierCheck,
      iban: { valid: true, normalized: 'IT60X0542811101000000123456' } as IdentifierCheck,
    });
    p.vies.set({
      status: 'unavailable',
      formal_valid: null,
      valid: null,
      name: null,
      address: null,
      country_code: 'IT',
      vat_number: '123',
      checked_at: null,
      source: 'vies',
    } as unknown as ViesResult);
    fixture.detectChanges();
  });
});
