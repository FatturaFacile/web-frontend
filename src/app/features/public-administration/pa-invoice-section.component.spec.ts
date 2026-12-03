import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  I18nService,
  PaReferenceBlock,
  PublicAdministrationApiService,
  SplitPreviewRequest,
} from '@core';
import { icons } from '../../icons-provider';
import { cigValidator, cupValidator } from './pa-codes';
import {
  PaInvoiceSectionComponent,
  PaInvoiceSectionControls,
} from './pa-invoice-section.component';

describe('PaInvoiceSectionComponent', () => {
  const catalogs = {
    cig_exemption_reasons: ['in_house'],
    reference_blocks: ['order', 'contract'],
    split_payment_exemptions: ['reverse_charge', 'no_vat'],
    nso_statuses: [],
    nso_cycles: [],
    nso_match_statuses: [],
    nso_actions: [],
    patterns: { cig: '', cup: '', ipa: '' },
  };
  const api = {
    getDictionary: vi.fn(),
    previewSplitPayment: vi.fn(),
  };

  function controls(): PaInvoiceSectionControls {
    return {
      pa_cig: new FormControl('', { nonNullable: true, validators: [cigValidator] }),
      pa_cup: new FormControl('', { nonNullable: true, validators: [cupValidator] }),
      pa_cig_exemption_reason: new FormControl<string | null>(null),
      pa_split_payment_exemption: new FormControl<string | null>(null),
      pa_reference_block: new FormControl<PaReferenceBlock | null>(null),
      pa_reference_id: new FormControl('', { nonNullable: true }),
      pa_reference_date: new FormControl<Date | null>(null),
    };
  }

  const request: SplitPreviewRequest = {
    contact_id: 'c-1',
    total_gross: '1220.00',
    total_tax: '220.00',
    items: [{ tax_rate: 22 }],
  };

  function create(c: PaInvoiceSectionControls, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(PaInvoiceSectionComponent);
    fixture.componentRef.setInput('controls', c);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.getDictionary.mockReturnValue(
      of({ success: true, message: 'ok', data: { locale: 'it', texts: {}, catalogs } }),
    );
    api.previewSplitPayment.mockReturnValue(
      of({
        success: true,
        message: 'ok',
        data: {
          public_administration: true,
          applies: true,
          reason: null,
          reason_label: null,
          total_gross: '1220.00',
          split_payment_vat: '220.00',
          withholding_amount: '0.00',
          net_payable: '1000.00',
        },
      }),
    );
    TestBed.configureTestingModule({
      imports: [PaInvoiceSectionComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: PublicAdministrationApiService, useValue: api },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
  });

  it('renders its labels from dictionary keys and the FPA12 format of a public administration', () => {
    const fixture = create(controls(), { publicAdministration: true });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('legend')?.textContent).toContain('PA.UI.invoice.section');
    expect(root.querySelector('[data-testid="pa-format"]')?.textContent).toContain(
      'PA.UI.invoice.format_badge',
    );
    expect(fixture.componentInstance['format']()).toBe('FPA12');
    expect(root.textContent).toContain('PA.UI.invoice.cig');
    expect(root.textContent).toContain('PA.UI.invoice.cup');
  });

  it('uses the FPR12 format for a private customer and shows the NSO order badge when there is one', () => {
    const fixture = create(controls(), { nsoOrderId: 'ORD-9' });

    expect(fixture.componentInstance['format']()).toBe('FPR12');
    expect(fixture.nativeElement.querySelector('[data-testid="pa-nso-badge"]')).not.toBeNull();
  });

  it('keeps CIG and CUP in capitals and flags a malformed one', () => {
    const c = controls();
    const fixture = create(c);

    c.pa_cig.setValue('z1a2b3c4d5');
    c.pa_cup.setValue('b12c34567890123');
    expect(c.pa_cig.value).toBe('Z1A2B3C4D5');
    expect(c.pa_cup.value).toBe('B12C34567890123');

    c.pa_cig.setValue('abc');
    expect(c.pa_cig.hasError('paCig')).toBe(true);
    expect(fixture.componentInstance['codeError'](c.pa_cig, 'cig')).toBe('PA.ERR.cig_invalid');
    c.pa_cup.setValue('1abc');
    expect(fixture.componentInstance['codeError'](c.pa_cup, 'cup')).toBe('PA.ERR.cup_invalid');
  });

  it('explains the automatic split payment and asks the exemption only when the user turned it off', () => {
    const fixture = create(controls(), { publicAdministration: true, splitOverride: false });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="pa-split-auto"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="pa-split-exemption"]')).toBeNull();

    fixture.componentRef.setInput('splitOverride', true);
    fixture.componentRef.setInput('exemptionRequired', true);
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="pa-split-auto"]')).toBeNull();
    expect(root.querySelector('[data-testid="pa-split-exemption"]')).not.toBeNull();
  });

  it('requires the exemption reason with the dictionary text', () => {
    const c = controls();
    const fixture = create(c, {
      publicAdministration: true,
      splitOverride: true,
      exemptionRequired: true,
    });
    c.pa_split_payment_exemption.setErrors({ required: true });

    expect(fixture.componentInstance['exemptionError']()).toBe('PA.ERR.split_payment_required');
  });

  it('shows the live amounts summary of the API: total, split VAT and net payable', async () => {
    const fixture = create(controls(), {
      publicAdministration: true,
      splitRequest: request,
      currency: 'EUR',
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector(
      '[data-testid="pa-summary"]',
    ) as HTMLElement;
    expect(api.previewSplitPayment).toHaveBeenCalledWith(request);
    expect(summary.textContent).toContain('PA.UI.invoice.summary_total');
    expect(summary.textContent).toContain('PA.UI.invoice.summary_split_vat');
    expect(summary.textContent).toContain('PA.UI.invoice.summary_net_payable');
    expect(summary.textContent).toContain('1,000.00');
  });

  it('shows no summary while there is nothing to preview', () => {
    const fixture = create(controls(), { publicAdministration: true, splitRequest: null });

    expect(fixture.nativeElement.querySelector('[data-testid="pa-summary"]')).toBeNull();
    expect(api.previewSplitPayment).not.toHaveBeenCalled();
  });
});
