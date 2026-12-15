import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TreasuryBankingApiService } from '@core/api/treasury-banking-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  F24Delegation,
  F24DelegationLine,
  F24DelegationStatus,
  F24TaxCode,
  F24ValidationResult,
} from '@core/models/treasury-banking.model';
import * as shared from '@shared';
import { icons } from '../../../../icons-provider';
import { TrF24Component } from './tr-f24.component';

vi.mock('@shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared')>();

  return {
    ...actual,
    downloadBlob: vi.fn(),
  };
});

interface ApiMock {
  getF24TaxCodes: ReturnType<typeof vi.fn>;
  getF24Delegations: ReturnType<typeof vi.fn>;
  getF24Delegation: ReturnType<typeof vi.fn>;
  createF24Delegation: ReturnType<typeof vi.fn>;
  updateF24Delegation: ReturnType<typeof vi.fn>;
  validateF24Delegation: ReturnType<typeof vi.fn>;
  generateF24File: ReturnType<typeof vi.fn>;
  markF24Paid: ReturnType<typeof vi.fn>;
  deleteF24Delegation: ReturnType<typeof vi.fn>;
  downloadF24File: ReturnType<typeof vi.fn>;
}

const TAX_CODES: F24TaxCode[] = [
  {
    section: 'erario',
    code: '6001',
    translation_key: 'tf24.code.6001',
    requires_installment: false,
    period_format: 'MM',
  },
  {
    section: 'inps',
    code: 'DM10',
    translation_key: 'tf24.code.DM10',
    requires_installment: false,
    period_format: 'MM',
  },
];

function makeLine(overrides: Partial<F24DelegationLine> = {}): F24DelegationLine {
  return {
    id: 'line-1',
    section: 'erario',
    tax_code: '6001',
    institution_code: '001',
    reference_number: 'REF1',
    installment: '0101',
    reference_period: '03',
    reference_year: '2026',
    debit_amount: '150.00',
    credit_amount: '0.00',
    ...overrides,
  };
}

function makeDelegation(overrides: Partial<F24Delegation> = {}): F24Delegation {
  return {
    id: 'f24-1',
    bank_account_id: 'ba-1',
    taxpayer_fiscal_code: 'RSSMRA80A01H501U',
    taxpayer_name: 'Rossi',
    taxpayer_first_name: 'Mario',
    taxpayer_birth_date: '1980-01-01',
    taxpayer_birth_place: 'Roma',
    taxpayer_birth_province: 'RM',
    taxpayer_gender: 'M',
    payment_date: '2026-04-16',
    status: 'draft',
    total_debit: '150.00',
    total_credit: '0.00',
    total_payable: '150.00',
    file_name: null,
    file_hash: null,
    validated_at: null,
    generated_at: null,
    has_compliance_visto: false,
    export_format: null,
    entratel_file_name: null,
    lines: [makeLine()],
    ...overrides,
  };
}

function createApiMock(overrides: Partial<ApiMock> = {}): ApiMock {
  const defaultDelegation = makeDelegation();

  return {
    getF24TaxCodes: vi.fn(() => of({ success: true, data: TAX_CODES })),
    getF24Delegations: vi.fn(() => of({ success: true, data: [defaultDelegation] })),
    getF24Delegation: vi.fn(() => of({ success: true, data: defaultDelegation })),
    createF24Delegation: vi.fn(() => of({ success: true, data: defaultDelegation })),
    updateF24Delegation: vi.fn(() => of({ success: true, data: defaultDelegation })),
    validateF24Delegation: vi.fn(() =>
      of({
        success: true,
        data: {
          valid: true,
          issues: [],
          delegation: makeDelegation({ status: 'validated' }),
        } satisfies F24ValidationResult,
      }),
    ),
    generateF24File: vi.fn(() =>
      of({
        success: true,
        data: makeDelegation({ status: 'generated', file_name: 'F24_001.txt' }),
      }),
    ),
    markF24Paid: vi.fn(() =>
      of({
        success: true,
        data: makeDelegation({ status: 'paid', file_name: 'F24_001.txt' }),
      }),
    ),
    deleteF24Delegation: vi.fn(() => of({ success: true, data: null })),
    downloadF24File: vi.fn(() => of(new Blob(['F24-CONTENT'], { type: 'text/plain' }))),
    ...overrides,
  };
}

async function mount(apiOverrides: Partial<ApiMock> = {}) {
  const api = createApiMock(apiOverrides);

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    providers: [
      provideNzI18n(en_US),
      provideNzIcons(icons),
      provideNzDateFnsAdapter(),
      provideHttpClient(),
      provideRouter([]),
      { provide: TreasuryBankingApiService, useValue: api },
      { provide: I18nService, useValue: { translate: (key: string) => key } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(TrF24Component);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, component: fixture.componentInstance, api };
}

describe('TrF24Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads tax codes and delegations on initialization', async () => {
    const { component, api } = await mount();

    expect(api.getF24TaxCodes).toHaveBeenCalledTimes(1);
    expect(api.getF24Delegations).toHaveBeenCalledTimes(1);
    expect(component['taxCodes']()).toEqual(TAX_CODES);
    expect(component['delegations']()).toHaveLength(1);
    expect(component['loading']()).toBe(false);
  });

  it('clears loading state when loading delegations fails', async () => {
    const { component } = await mount({
      getF24Delegations: vi.fn(() => throwError(() => new Error('Network error'))),
    });

    expect(component['loading']()).toBe(false);
    expect(component['delegations']()).toEqual([]);
  });

  it('maps each delegation status to its tag color and filters tax codes by section', async () => {
    const { component } = await mount();
    const statuses: F24DelegationStatus[] = [
      'draft',
      'validated',
      'generated',
      'submitted',
      'settled',
      'rejected',
      'paid',
    ];

    for (const status of statuses) {
      expect(component['color'](status)).toBeTruthy();
    }

    expect(component['codesOf']('erario')).toEqual([TAX_CODES[0]]);
    expect(component['codesOf']('inps')).toEqual([TAX_CODES[1]]);
    expect(component['codesOf']('imu')).toEqual([]);
  });

  it('opens a blank form when id is null and closes the drawer', async () => {
    const { component, fixture } = await mount();
    component['errors'].set(['Previous error']);

    component['open'](null);
    fixture.detectChanges();

    expect(component['drawerOpen']()).toBe(true);
    expect(component['errors']()).toEqual([]);
    expect(component['status']()).toBeNull();
    expect(component['delegation']()).toBeNull();
    expect(component['form']().id).toBeNull();
    expect(component['form']().lines).toHaveLength(1);
    expect(component['locked']()).toBe(false);
    expect(component['hasFile']()).toBe(false);

    component['close']();
    fixture.detectChanges();

    expect(component['drawerOpen']()).toBe(false);
  });

  it('opens an existing delegation and populates nullable fields with defaults', async () => {
    const minimal = makeDelegation({
      id: 'f24-min',
      taxpayer_first_name: null,
      taxpayer_birth_date: null,
      taxpayer_birth_place: null,
      taxpayer_birth_province: null,
      taxpayer_gender: null,
      has_compliance_visto: undefined,
      lines: [],
      status: 'generated',
      file_name: 'f24.txt',
    });
    const { component, api, fixture } = await mount({
      getF24Delegation: vi.fn(() => of({ success: true, data: minimal })),
    });

    component['open']('f24-min');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getF24Delegation).toHaveBeenCalledWith('f24-min');
    expect(component['drawerOpen']()).toBe(true);
    expect(component['status']()).toBe('generated');
    expect(component['locked']()).toBe(true);
    expect(component['hasFile']()).toBe(true);
    expect(component['form']().taxpayer_first_name).toBe('');
    expect(component['form']().taxpayer_birth_date).toBeNull();
    expect(component['form']().taxpayer_birth_place).toBe('');
    expect(component['form']().taxpayer_birth_province).toBe('');
    expect(component['form']().taxpayer_gender).toBe('');
    expect(component['form']().has_compliance_visto).toBe(false);
    expect(component['form']().lines).toHaveLength(1);
  });

  it('computes hasFile for entratel and non-entratel export formats', async () => {
    const { component } = await mount();

    component['delegation'].set(
      makeDelegation({ status: 'generated', export_format: 'entratel', entratel_file_name: 'E.txt', file_name: null }),
    );
    expect(component['hasFile']()).toBe(true);

    component['delegation'].set(
      makeDelegation({ status: 'submitted', export_format: 'entratel', entratel_file_name: null, file_name: 'C.txt' }),
    );
    expect(component['hasFile']()).toBe(false);

    component['delegation'].set(
      makeDelegation({ status: 'draft', export_format: 'cbi', file_name: 'C.txt' }),
    );
    expect(component['hasFile']()).toBe(false);
  });

  it('edits form fields and manages lines via set, patch, addLine, addLines, and removeLine', async () => {
    const { component } = await mount();
    component['open'](null);

    component['set']({ taxpayer_fiscal_code: 'BNCLGU90B02F205X', taxpayer_name: 'Bianchi' });
    expect(component['form']().taxpayer_fiscal_code).toBe('BNCLGU90B02F205X');

    component['patch'](0, { tax_code: '6001', debit_amount: '100.00' });
    expect(component['form']().lines[0]?.tax_code).toBe('6001');
    expect(component['balance']().balanced).toBe(true);

    component['addLine']();
    expect(component['form']().lines).toHaveLength(2);

    component['patch'](1, { tax_code: '', debit_amount: '0', credit_amount: '0' });
    component['addLines']([makeLine({ id: 'prefill-1', tax_code: '6002', debit_amount: '50.00' })]);
    expect(component['form']().lines).toHaveLength(2);
    expect(component['form']().lines[1]?.tax_code).toBe('6002');

    component['removeLine'](1);
    expect(component['form']().lines).toHaveLength(1);
  });

  it('renders balance alert states for creditExceedsDebit, zeroBalance, and balanced', async () => {
    const { component, fixture } = await mount();
    component['open'](null);

    component['patch'](0, { debit_amount: '50.00', credit_amount: '100.00' });
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="credit-exceeds"]')).not.toBeNull();

    component['patch'](0, { debit_amount: '100.00', credit_amount: '100.00' });
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="zero-balance"]')).not.toBeNull();

    component['patch'](0, { debit_amount: '100.00', credit_amount: '20.00' });
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="balanced"]')).not.toBeNull();
  });

  it('does not save when payment_date is missing', async () => {
    const { component, api } = await mount();
    component['open'](null);

    component['save']();

    expect(api.createF24Delegation).not.toHaveBeenCalled();
    expect(api.updateF24Delegation).not.toHaveBeenCalled();
  });

  it('creates a new delegation on save when id is null', async () => {
    const created = makeDelegation({ id: 'f24-new', status: 'draft' });
    const { component, api } = await mount({
      createF24Delegation: vi.fn(() => of({ success: true, data: created })),
    });

    component['open'](null);
    component['set']({
      taxpayer_fiscal_code: 'RSSMRA80A01H501U',
      taxpayer_name: 'Rossi',
      taxpayer_first_name: 'Mario',
      taxpayer_birth_date: new Date('1980-01-01T00:00:00'),
      taxpayer_birth_place: 'Roma',
      taxpayer_birth_province: 'RM',
      taxpayer_gender: 'M',
      payment_date: new Date('2026-04-16T00:00:00'),
      has_compliance_visto: true,
    });
    component['patch'](0, { id: 'temp-id', tax_code: '6001', debit_amount: '200.00' });

    component['save']();

    expect(api.createF24Delegation).toHaveBeenCalledWith(
      expect.objectContaining({
        taxpayer_fiscal_code: 'RSSMRA80A01H501U',
        taxpayer_birth_date: '1980-01-01',
        payment_date: '2026-04-16',
        has_compliance_visto: true,
        lines: [expect.objectContaining({ id: undefined, tax_code: '6001', debit_amount: '200.00' })],
      }),
    );
    expect(component['form']().id).toBe('f24-new');
    expect(component['busy']()).toBe(false);
    expect(api.getF24Delegations).toHaveBeenCalledTimes(2);
  });

  it('updates an existing delegation on save with null optional fields', async () => {
    const updated = makeDelegation({ id: 'f24-1', status: 'draft' });
    const { component, api } = await mount({
      updateF24Delegation: vi.fn(() => of({ success: true, data: updated })),
    });

    component['open']('f24-1');
    component['set']({
      taxpayer_first_name: '',
      taxpayer_birth_date: null,
      taxpayer_birth_place: '',
      taxpayer_birth_province: '',
      taxpayer_gender: '',
      payment_date: new Date('2026-05-16T00:00:00'),
    });

    component['save']();

    expect(api.updateF24Delegation).toHaveBeenCalledWith(
      'f24-1',
      expect.objectContaining({
        taxpayer_first_name: null,
        taxpayer_birth_date: null,
        taxpayer_birth_place: null,
        taxpayer_birth_province: null,
        taxpayer_gender: null,
        payment_date: '2026-05-16',
      }),
    );
  });

  it('captures API errors when save fails', async () => {
    const { component, fixture } = await mount({
      createF24Delegation: vi.fn(() =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { message: 'Validation failed', errors: { taxpayer_fiscal_code: ['Invalid fiscal code'] } },
            }),
        ),
      ),
    });

    component['open'](null);
    component['set']({ payment_date: new Date('2026-04-16T00:00:00') });
    component['save']();
    fixture.detectChanges();

    expect(component['busy']()).toBe(false);
    expect(component['errors']()).toEqual(['Invalid fiscal code']);
    expect(document.querySelector('[data-testid="f24-errors"]')).not.toBeNull();
  });

  it('validates a delegation with and without format, handles issues, and handles errors', async () => {
    const { component, api } = await mount();

    component['open'](null);
    component['validate']();
    expect(api.validateF24Delegation).not.toHaveBeenCalled();

    component['open']('f24-1');
    api.validateF24Delegation.mockReturnValueOnce(
      of({
        success: true,
        data: {
          valid: false,
          issues: [{ field: 'lines', code: 'E01', message: 'Missing tax code' } as never],
          delegation: makeDelegation({ status: 'draft' }),
        } satisfies F24ValidationResult,
      }),
    );

    component['validate']('entratel');
    expect(api.validateF24Delegation).toHaveBeenCalledWith('f24-1', 'entratel');
    expect(component['errors']()).toEqual(['Missing tax code']);
    expect(component['status']()).toBe('draft');
    expect(component['busy']()).toBe(false);

    api.validateF24Delegation.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'Server error' } })),
    );
    component['validate']();
    expect(component['errors']()).toEqual(['Server error']);
    expect(component['busy']()).toBe(false);
  });

  it('generates file, marks paid, handles onChanged, and deletes delegation', async () => {
    const { component, api } = await mount();

    component['open'](null);
    component['generate']();
    component['markPaid']();
    component['remove']();
    expect(api.generateF24File).not.toHaveBeenCalled();
    expect(api.markF24Paid).not.toHaveBeenCalled();
    expect(api.deleteF24Delegation).not.toHaveBeenCalled();

    component['open']('f24-1');
    component['generate']();
    expect(api.generateF24File).toHaveBeenCalledWith('f24-1');
    expect(component['status']()).toBe('generated');

    component['markPaid']();
    expect(api.markF24Paid).toHaveBeenCalledWith('f24-1');
    expect(component['status']()).toBe('paid');

    const refreshed = makeDelegation({ id: 'f24-1', status: 'submitted' });
    component['onChanged'](refreshed);
    expect(component['status']()).toBe('submitted');

    component['remove']();
    expect(api.deleteF24Delegation).toHaveBeenCalledWith('f24-1');
    expect(component['drawerOpen']()).toBe(false);
  });

  it('downloads current and table-row delegations with expected filenames', async () => {
    const entratel = makeDelegation({
      id: 'f24-ent',
      status: 'generated',
      export_format: 'entratel',
      entratel_file_name: 'ENT_123.txt',
    });
    const fallback = makeDelegation({
      id: 'f24-fb',
      status: 'generated',
      export_format: 'cbi',
      file_name: null,
      taxpayer_fiscal_code: 'ABCDEF80A01H501U',
    });
    const { component, api } = await mount({
      getF24Delegations: vi.fn(() => of({ success: true, data: [entratel, fallback] })),
      getF24Delegation: vi.fn(() => of({ success: true, data: entratel })),
    });

    component['open'](null);
    component['downloadCurrent']();
    expect(api.downloadF24File).not.toHaveBeenCalled();

    component['open']('f24-ent');
    component['downloadCurrent']();
    expect(api.downloadF24File).toHaveBeenCalledWith('f24-ent');
    expect(shared.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'ENT_123.txt');

    component['download'](fallback);
    expect(shared.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'F24_ABCDEF80A01H501U.txt');
  });
});
