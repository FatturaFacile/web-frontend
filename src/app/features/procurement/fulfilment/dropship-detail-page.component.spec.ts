import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n';
import { Dropshipment } from '@domain/procurement/purchase-order-fulfilment.models';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { DropshipDetailPageComponent } from './dropship-detail-page.component';
import { PurchaseOrderFulfilmentStore } from './purchase-order-fulfilment.store';

/** Protected members of the page that the spec drives. */
interface PageHarness {
  vatForm: { getRawValue(): { vat_scheme: string | null; reason: string }; patchValue(v: unknown): void; valid: boolean };
  vatOverrideVisible: () => boolean;
  openVatOverride(current: string | null): void;
  overrideVat(id: string): void;
  recomputeVat(id: string): void;
}

function dropship(overrides: Partial<Dropshipment> = {}): Dropshipment {
  return {
    id: 'ds-1',
    purchase_order_id: 'po-1',
    sales_order_id: 'so-1',
    status: 'pending',
    recipient_name: 'Cliente SA',
    recipient_street: 'Via Nassa',
    recipient_house_number: '12',
    recipient_postal_code: '6900',
    recipient_city: 'Lugano',
    recipient_region: 'TI',
    recipient_country_code: 'CH',
    recipient_phone: null,
    recipient_email: null,
    delivery_notes: null,
    ddt_number: null,
    ddt_payload: null,
    supplier_shipment_reference: null,
    delivery_proof_reference: null,
    billing_authorized: false,
    billing_authorization_reference: null,
    ddt_issued_at: null,
    delivered_at: null,
    billing_authorized_at: null,
    vat_scheme: 'export',
    vat_scheme_source: 'auto',
    vat_buyer_country: 'IT',
    vat_supplier_country: 'IT',
    vat_customer_country: 'CH',
    vat_reverse_charge_purchase: false,
    vat_reverse_charge_sale: false,
    vat_import: false,
    vat_zero_rated_sale: true,
    vat_requires_foreign_registration: false,
    vat_annotation_keys: ['procurement.dropship.vat.annotation.export_art_8_dpr_633_72'],
    vat_legal_reference: 'art. 8 DPR 633/72',
    intrastat_required: false,
    intrastat_flow: null,
    vat_override_reason: null,
    vat_overridden_at: null,
    ...overrides,
  };
}

describe('DropshipDetailPageComponent VAT scheme', () => {
  const selected = signal<Dropshipment | null>(dropship());
  const store = {
    busy: signal(false),
    error: signal<string | null>(null),
    selectedDropship: selected,
    loadDropshipment: vi.fn(() => of(dropship())),
    overrideDropshipVatScheme: vi.fn(() => of(dropship({ vat_scheme: 'domestic', vat_scheme_source: 'manual' }))),
    recomputeDropshipVatScheme: vi.fn(() => of(dropship())),
  };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    selected.set(dropship());
    TestBed.configureTestingModule({
      imports: [DropshipDetailPageComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'ds-1' } } } },
        { provide: PurchaseOrderFulfilmentStore, useValue: store },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { currentLanguage: signal<'en'>('en'), translate: vi.fn((key: string) => key) } },
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(DropshipDetailPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the resolved scheme, its annotation key and the legal reference', () => {
    const el: HTMLElement = render().nativeElement;

    expect(el.querySelector('[data-testid="dropship-vat-scheme"]')?.textContent).toContain('purchases.dropship.vat.schemes.export');
    expect(el.querySelector('[data-testid="dropship-vat-zero"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="dropship-vat-annotation"]')?.textContent).toContain('export_art_8_dpr_633_72');
    expect(el.textContent).toContain('art. 8 DPR 633/72');
    expect(el.querySelector('[data-testid="dropship-vat-manual"]')).toBeNull();
  });

  it('flags a manual override, the Intrastat flow and the foreign registration warning', () => {
    selected.set(
      dropship({
        vat_scheme: 'eu_triangulation',
        vat_scheme_source: 'manual',
        intrastat_required: true,
        intrastat_flow: 'dispatches',
        vat_requires_foreign_registration: true,
        vat_override_reason: 'Agreed with the tax advisor',
      }),
    );
    const el: HTMLElement = render().nativeElement;

    expect(el.querySelector('[data-testid="dropship-vat-manual"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="dropship-vat-intrastat"]')?.textContent).toContain('purchases.dropship.vat.flows.dispatches');
    expect(el.querySelector('[data-testid="dropship-vat-foreign"]')).not.toBeNull();
    expect(el.textContent).toContain('Agreed with the tax advisor');
  });

  it('hides the override controls once the invoicing is authorised', () => {
    selected.set(dropship({ billing_authorized: true }));
    const el: HTMLElement = render().nativeElement;

    expect(el.querySelector('[data-testid="dropship-vat-override"]')).toBeNull();
    expect(el.querySelector('[data-testid="dropship-vat-recompute"]')).toBeNull();
  });

  it('sends the chosen scheme and the trimmed reason to the store and closes the dialog', () => {
    const page = render().componentInstance as unknown as PageHarness;

    page.openVatOverride('export');
    expect(page.vatOverrideVisible()).toBe(true);
    expect(page.vatForm.valid).toBe(false);

    page.vatForm.patchValue({ vat_scheme: 'domestic', reason: '  Goods stay in Italy  ' });
    page.overrideVat('ds-1');

    expect(store.overrideDropshipVatScheme).toHaveBeenCalledWith('ds-1', { vat_scheme: 'domestic', reason: 'Goods stay in Italy' });
    expect(page.vatOverrideVisible()).toBe(false);
    expect(message.success).toHaveBeenCalledWith('purchases.dropship.vat.overridden');
  });

  it('recomputes the scheme through the store', () => {
    const page = render().componentInstance as unknown as PageHarness;

    page.recomputeVat('ds-1');

    expect(store.recomputeDropshipVatScheme).toHaveBeenCalledWith('ds-1');
    expect(message.success).toHaveBeenCalledWith('purchases.dropship.vat.recomputed');
  });
});
