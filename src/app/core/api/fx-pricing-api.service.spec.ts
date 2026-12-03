import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FxpPriceListPayload, FxpRoundingProfilePayload } from '../models';
import { FxPricingApiService } from './fx-pricing-api.service';

describe('FxPricingApiService', () => {
  let service: FxPricingApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/fx-pricing`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FxPricingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FxPricingApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const listPayload: FxpPriceListPayload = {
    code: 'CHF-RETAIL',
    name: 'Retail CHF',
    peg_source_type: 'BASE_PRICE_LIST',
    base_price_list_id: 'base-1',
    base_currency: 'EUR',
    target_currency: 'CHF',
    pegged_fx_rate: 0.94,
    fx_source: 'SNB_BNS',
    markup_percentage: 5,
    rounding_profile_id: 'rp-1',
    min_margin_percentage: 12,
    fx_clause_enabled: true,
    fx_clause_threshold_pct: 2.5,
    fx_clause_template_key: 'PDF.QUOTE.FX_CLAUSE.STANDARD',
    valid_from: null,
    valid_to: null,
    is_active: true,
  };

  const profilePayload: FxpRoundingProfilePayload = {
    code: 'RETAIL_CUSTOM',
    name: 'Retail custom',
    currency_code: 'CHF',
    strategy: 'CUSTOM_STEP',
    direction: 'NEAREST',
    step_value: 0.25,
    decimal_places: 2,
    price_tiers: [],
    is_default: false,
    is_active: true,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getSpotRate', 'GET', 'spot-rate', () => service.getSpotRate('EUR', 'CHF', 'SNB_BNS')],
    [
      'listRoundingProfiles',
      'GET',
      'rounding-profiles',
      () => service.listRoundingProfiles({ active: true }),
    ],
    ['getRoundingProfile', 'GET', 'rounding-profiles/rp1', () => service.getRoundingProfile('rp1')],
    [
      'createRoundingProfile',
      'POST',
      'rounding-profiles',
      () => service.saveRoundingProfile(profilePayload),
    ],
    [
      'updateRoundingProfile',
      'PUT',
      'rounding-profiles/rp1',
      () => service.saveRoundingProfile(profilePayload, 'rp1'),
    ],
    [
      'deleteRoundingProfile',
      'DELETE',
      'rounding-profiles/rp1',
      () => service.deleteRoundingProfile('rp1'),
    ],
    [
      'previewRounding',
      'POST',
      'rounding-profiles/preview',
      () => service.previewRounding({ amount: 47.83, rounding_profile_id: 'rp1' }),
    ],
    ['listPriceLists', 'GET', 'price-lists', () => service.listPriceLists({ currency: 'CHF' })],
    ['getPriceList', 'GET', 'price-lists/pl1', () => service.getPriceList('pl1')],
    ['createPriceList', 'POST', 'price-lists', () => service.savePriceList(listPayload)],
    ['updatePriceList', 'PUT', 'price-lists/pl1', () => service.savePriceList(listPayload, 'pl1')],
    ['deletePriceList', 'DELETE', 'price-lists/pl1', () => service.deletePriceList('pl1')],
    [
      'getClausePreview',
      'GET',
      'price-lists/pl1/clause-preview',
      () => service.getClausePreview('pl1', 'de'),
    ],
    ['listItems', 'GET', 'price-lists/pl1/items', () => service.listItems('pl1')],
    [
      'addItem',
      'POST',
      'price-lists/pl1/items',
      () => service.addItem('pl1', { product_id: 'p1', unit_price: 12.5 }),
    ],
    [
      'generateItems',
      'POST',
      'price-lists/pl1/items/generate',
      () => service.generateItems('pl1', { overwrite_overrides: true }),
    ],
    [
      'updateItem',
      'PUT',
      'price-lists/pl1/items/it1',
      () => service.updateItem('pl1', 'it1', { unit_price: 13 }),
    ],
    [
      'resetOverride',
      'POST',
      'price-lists/pl1/items/it1/reset-override',
      () => service.resetOverride('pl1', 'it1'),
    ],
    ['deleteItem', 'DELETE', 'price-lists/pl1/items/it1', () => service.deleteItem('pl1', 'it1')],
    ['getCorridor', 'GET', 'price-lists/pl1/corridor', () => service.getCorridor('pl1')],
    [
      'saveCorridor',
      'PUT',
      'price-lists/pl1/corridor',
      () =>
        service.saveCorridor('pl1', {
          reference_fx_rate: 0.94,
          lower_tolerance_pct: 2.5,
          upper_tolerance_pct: 2.5,
          consecutive_breach_days_threshold: 3,
          auto_propose_recalculation: true,
          is_active: true,
        }),
    ],
    [
      'evaluateCorridor',
      'POST',
      'price-lists/pl1/corridor/evaluate',
      () => service.evaluateCorridor('pl1'),
    ],
    [
      'listProposals',
      'GET',
      'corridor-proposals',
      () => service.listProposals({ status: 'PENDING' }),
    ],
    [
      'dismissProposal',
      'POST',
      'corridor-proposals/pr1/dismiss',
      () => service.dismissProposal('pr1'),
    ],
    [
      'previewReprice',
      'POST',
      'price-lists/pl1/reprice/preview',
      () => service.previewReprice('pl1', { new_fx_rate: 0.98 }),
    ],
    [
      'applyReprice',
      'POST',
      'price-lists/pl1/reprice',
      () => service.applyReprice('pl1', { new_fx_rate: 0.98, proposal_id: 'pr1' }),
    ],
    [
      'evaluateDocument',
      'POST',
      'margin-guard/evaluate',
      () => service.evaluateDocument('QUOTE', 'q1'),
    ],
    [
      'previewMarginLine',
      'POST',
      'margin-guard/preview-line',
      () => service.previewMarginLine({ product_id: 'p1', currency: 'CHF', unit_price: 47.85 }),
    ],
    [
      'listAlerts',
      'GET',
      'margin-guard/alerts',
      () => service.listAlerts({ document_type: 'QUOTE' }),
    ],
    [
      'unlockDocument (quote)',
      'POST',
      'margin-guard/documents/QUOTE/q1/unlock',
      () => service.unlockDocument('QUOTE', 'q1', 'Strategic customer'),
    ],
    [
      'unlockDocument (sales order)',
      'POST',
      'margin-guard/documents/SALES_ORDER/o1/unlock',
      () => service.unlockDocument('SALES_ORDER', 'o1', 'Strategic customer'),
    ],
    [
      'unlockAlert',
      'POST',
      'margin-guard/alerts/al1/unlock',
      () => service.unlockAlert('al1', 'Strategic customer'),
    ],
    [
      'rejectAlert',
      'POST',
      'margin-guard/alerts/al1/reject',
      () => service.rejectAlert('al1', 'Too low'),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the price list filters as query parameters and leaves out the blank ones', () => {
    service
      .listPriceLists({
        currency: 'CHF',
        corridor_status: 'BREACH_PROPOSAL_READY',
        active: true,
        search: '',
        page: 2,
      })
      .subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/price-lists`);
    expect(request.request.params.get('currency')).toBe('CHF');
    expect(request.request.params.get('corridor_status')).toBe('BREACH_PROPOSAL_READY');
    expect(request.request.params.get('active')).toBe('true');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.has('peg_source')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('asks the spot rate of a pair with the source, and without a source for the manual one', () => {
    service.getSpotRate('EUR', 'CHF', 'ECB_BCE').subscribe();
    const first = httpTesting.expectOne((candidate) => candidate.url === `${base}/spot-rate`);
    expect(first.request.params.get('from')).toBe('EUR');
    expect(first.request.params.get('to')).toBe('CHF');
    expect(first.request.params.get('source')).toBe('ECB_BCE');
    first.flush({ success: true, message: 'ok', data: null });

    service.getSpotRate('USD', 'CHF', 'MANUAL').subscribe();
    const second = httpTesting.expectOne((candidate) => candidate.url === `${base}/spot-rate`);
    expect(second.request.params.has('source')).toBe(false);
    second.flush({ success: true, message: 'ok', data: null });
  });

  it('asks the clause preview in the chosen PDF language', () => {
    service.getClausePreview('pl1', 'fr').subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/price-lists/pl1/clause-preview`,
    );
    expect(request.request.params.get('locale')).toBe('fr');
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('filters the items by search and by manual overrides', () => {
    service
      .listItems('pl1', { search: 'espresso', overrides_only: true, per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/price-lists/pl1/items`,
    );
    expect(request.request.params.get('search')).toBe('espresso');
    expect(request.request.params.get('overrides_only')).toBe('1');
    expect(request.request.params.get('per_page')).toBe('25');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('leaves the overrides filter out when it is off', () => {
    service.listItems('pl1', { overrides_only: false }).subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/price-lists/pl1/items`,
    );
    expect(request.request.params.has('overrides_only')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the price list exactly as typed', () => {
    service.savePriceList(listPayload).subscribe();

    const request = httpTesting.expectOne(`${base}/price-lists`);
    expect(request.request.body).toEqual(listPayload);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the rules of the live rounding tester with the amount', () => {
    service
      .previewRounding({
        amount: 47.83,
        strategy: 'CUSTOM_STEP',
        step_value: 0.25,
        direction: 'UP',
        price_tiers: [],
      })
      .subscribe();

    const request = httpTesting.expectOne(`${base}/rounding-profiles/preview`);
    expect(request.request.body).toEqual({
      amount: 47.83,
      strategy: 'CUSTOM_STEP',
      step_value: 0.25,
      direction: 'UP',
      price_tiers: [],
    });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the preview and the application of a repricing with the rate, the overrides option and the proposal', () => {
    service
      .previewReprice('pl1', { new_fx_rate: 0.98, preserve_manual_overrides: false })
      .subscribe();
    const preview = httpTesting.expectOne(`${base}/price-lists/pl1/reprice/preview`);
    expect(preview.request.body).toEqual({ new_fx_rate: 0.98, preserve_manual_overrides: false });
    preview.flush({ success: true, message: 'ok', data: null });

    service
      .applyReprice('pl1', {
        new_fx_rate: 0.98,
        preserve_manual_overrides: true,
        proposal_id: 'pr1',
      })
      .subscribe();
    const apply = httpTesting.expectOne(`${base}/price-lists/pl1/reprice`);
    expect(apply.request.body).toEqual({
      new_fx_rate: 0.98,
      preserve_manual_overrides: true,
      proposal_id: 'pr1',
    });
    apply.flush({ success: true, message: 'ok', data: null });
  });

  it('evaluates a stored document by its type and id', () => {
    service.evaluateDocument('SALES_ORDER', 'o1').subscribe();

    const request = httpTesting.expectOne(`${base}/margin-guard/evaluate`);
    expect(request.request.body).toEqual({ document_type: 'SALES_ORDER', document_id: 'o1' });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('unlocks a whole document with the mandatory reason', () => {
    service.unlockDocument('QUOTE', 'q1', 'Strategic customer, approved by the board').subscribe();

    const request = httpTesting.expectOne(`${base}/margin-guard/documents/QUOTE/q1/unlock`);
    expect(request.request.body).toEqual({
      override_reason: 'Strategic customer, approved by the board',
    });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the filters of the alerts of one document', () => {
    service
      .listAlerts({ document_type: 'SALES_ORDER', document_id: 'o1', status: 'BLOCKED' })
      .subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/margin-guard/alerts`,
    );
    expect(request.request.params.get('document_type')).toBe('SALES_ORDER');
    expect(request.request.params.get('document_id')).toBe('o1');
    expect(request.request.params.get('status')).toBe('BLOCKED');
    request.flush({ success: true, message: 'ok', data: [] });
  });
});
